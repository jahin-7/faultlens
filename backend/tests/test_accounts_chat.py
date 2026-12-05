"""Accounts, saved history and the assistant endpoint."""
import json


import pytest
from fastapi.testclient import TestClient

from app import chat as chat_module
from app.config import load_settings
from app.main import app

pytestmark = pytest.mark.skipif(
    not (load_settings().artifact_dir / "faultlens_model.joblib").exists(),
    reason="Model artifact not present",
)

READING = {"type": "M", "air_temperature_k": 303.5, "process_temperature_k": 311.6,
           "rotational_speed_rpm": 1330, "torque_nm": 52.0, "tool_wear_min": 90}


def signup(client, email="sam@example.com"):
    return client.post("/auth/signup", json={"name": "Sam", "email": email, "password": "correct-horse"})


def test_signup_login_logout_cycle():
    c = TestClient(app)
    r = signup(c, "cycle@example.com")
    assert r.status_code == 201 and r.json()["email"] == "cycle@example.com"
    assert c.get("/auth/me").json()["name"] == "Sam"
    assert c.post("/auth/logout").status_code == 204
    assert c.get("/auth/me").json() is None
    assert c.post("/auth/login", json={"email": "Cycle@Example.com", "password": "correct-horse"}).status_code == 200
    assert c.get("/auth/me").json()["email"] == "cycle@example.com"


def test_signup_rejects_duplicates_and_weak_input():
    c = TestClient(app)
    assert signup(c, "dupe@example.com").status_code == 201
    assert signup(TestClient(app), "dupe@example.com").status_code == 409
    bad = TestClient(app).post("/auth/signup", json={"name": "A", "email": "not-an-email", "password": "short"})
    assert bad.status_code == 422


def test_wrong_password_is_rejected():
    c = TestClient(app)
    signup(c, "wrongpw@example.com")
    r = TestClient(app).post("/auth/login", json={"email": "wrongpw@example.com", "password": "nope-nope"})
    assert r.status_code == 401


def test_predictions_saved_only_for_signed_in_users():
    anon = TestClient(app)
    assert anon.post("/predict", json=READING).status_code == 200
    assert anon.get("/history").status_code == 401

    c = TestClient(app)
    signup(c, "history@example.com")
    c.post("/predict?label=Hot%20workshop%20bay", json=READING)
    csv = "Type,Air temperature [K],Process temperature [K],Rotational speed [rpm],Torque [Nm],Tool wear [min]\nM,300,310,1500,40,100\n"
    c.post("/predict/batch", files={"file": ("shift.csv", csv.encode(), "text/csv")})
    items = c.get("/history").json()
    assert [i["kind"] for i in items] == ["batch", "manual"]
    assert items[1]["label"] == "Hot workshop bay"
    assert items[1]["summary"]["prediction"] == 1
    detail = c.get(f"/history/{items[0]['id']}").json()
    assert detail["detail"]["summary"]["valid"] == 1


def test_users_cannot_see_each_others_history():
    a, b = TestClient(app), TestClient(app)
    signup(a, "alice@example.com")
    signup(b, "bob@example.com")
    a.post("/predict", json=READING)
    item_id = a.get("/history").json()[0]["id"]
    assert b.get(f"/history/{item_id}").status_code == 404
    assert b.delete(f"/history/{item_id}").status_code == 404
    assert a.delete(f"/history/{item_id}").status_code == 204


def test_chat_without_key_explains_setup():
    r = TestClient(app).post("/chat", json={"messages": [{"role": "user", "content": "Hi"}]})
    assert r.status_code == 503
    assert "ASSISTANT_API_KEY" in r.json()["detail"]


def test_chat_runs_model_tool_and_returns_grounded_reply(monkeypatch):
    monkeypatch.setenv("ASSISTANT_API_KEY", "test-key")
    monkeypatch.setenv("ASSISTANT_MODEL", "test-model")
    seen = []

    def fake_call(client, settings, messages):
        seen.append({"model": settings.assistant_model, "messages": [dict(m) for m in messages]})
        if len(seen) == 1:
            return {"role": "assistant", "content": None, "tool_calls": [{
                "id": "call_1", "type": "function",
                "function": {"name": "predict_machine", "arguments": json.dumps(READING)}}]}
        return {"role": "assistant", "content": "This machine is above the threshold.\nSource: trained model prediction"}

    monkeypatch.setattr(chat_module, "_call_llm", fake_call)
    r = TestClient(app).post("/chat", json={"messages": [{"role": "user", "content": "Is this risky?"}], "page": "Analyze"})
    assert r.status_code == 200
    body = r.json()
    assert body["used_model"] is True
    assert body["sources"] == ["trained model prediction"]
    tool_msg = seen[1]["messages"][-1]
    assert tool_msg["role"] == "tool" and json.loads(tool_msg["content"])["prediction"] == 1
    assert "PROJECT FACTS" in seen[0]["messages"][0]["content"]
    assert seen[0]["model"] == "test-model"


def test_session_cookie_is_secure_over_https_proxy():
    c = TestClient(app)
    r = c.post("/auth/signup", json={"name": "Tls", "email": "tls@example.com", "password": "correct-horse"},
               headers={"x-forwarded-proto": "https"})
    cookie = r.headers["set-cookie"].lower()
    assert "secure" in cookie and "httponly" in cookie and "samesite=lax" in cookie
    plain = TestClient(app).post("/auth/signup", json={"name": "P", "email": "plain@example.com", "password": "correct-horse"})
    assert "secure" not in plain.headers["set-cookie"].lower()


def test_demo_account_signs_in_and_is_reused():
    client = TestClient(app)
    first = client.post("/auth/demo")
    assert first.status_code == 200
    me = client.get("/auth/me").json()
    assert me["email"] == "demo@faultlens.local" and me["demo"] is True
    client.post("/auth/logout")
    assert client.post("/auth/demo").json()["id"] == first.json()["id"]


def test_demo_account_can_be_turned_off(monkeypatch):
    client = TestClient(app)
    monkeypatch.setenv("FAULTLENS_DEMO_LOGIN", "0")
    assert client.post("/auth/demo").status_code == 404


def test_new_accounts_are_not_demo():
    c = TestClient(app)
    assert signup(c, "fresh@example.com").json()["demo"] is False
    assert c.get("/auth/me").json()["demo"] is False
    assert c.get("/history").json() == []

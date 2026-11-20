import os
import tempfile

# Keep tests off the real demo database and away from the real assistant API.
_tmp = tempfile.mkdtemp(prefix="faultlens-test-")
os.environ["FAULTLENS_DATABASE"] = os.path.join(_tmp, "test.db")
os.environ["ASSISTANT_API_KEY"] = ""
os.environ["ASSISTANT_MODEL"] = ""
os.environ["FAULTLENS_SECURE_COOKIES"] = ""

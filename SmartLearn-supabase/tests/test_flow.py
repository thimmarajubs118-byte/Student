import os, sys
from types import SimpleNamespace as NS
sys.path.insert(0, os.getcwd())
import app as m

class Query:
    def __init__(self, data): self.data = data
    def __getattr__(self, name): return lambda *a, **k: self
    def execute(self): return NS(data=self.data)

def test_pages_and_guards(monkeypatch):
    m.app.config.update(TESTING=True, WTF_CSRF_ENABLED=False)
    c = m.app.test_client()
    assert c.get("/").status_code == 302 and c.get("/register").status_code == 200
    topic = dict(id=1, owner="u", subject="B", module="1", name="HDFS", subtopics="x", notes="n", published=True)
    user = dict(id="u", name="N", role="faculty", approved=True)
    row = dict(id=1, question="Q", answer="a", marks=5, student="S", response="r", score=None, feedback="", approved=False)
    tables = {"profiles": [user], "topics": [topic], "questions": [dict(id=1, text="Q", answer="a", marks=5)]}
    sb = NS(table=lambda n: Query(tables[n]), rpc=lambda n, *a: Query([row]))
    monkeypatch.setattr(m.db, "restore", lambda *a: (sb, NS(access_token="a", refresh_token="r", user=NS(id="u"))))
    with c.session_transaction() as s: s["tokens"] = ["a", "r"]
    for url in ("/", "/topics/1"): assert c.get(url).status_code == 200
    assert c.get("/topics/1/pdf").data.startswith(b"%PDF")
    assert c.get("/topics/1/test").status_code == 403
    user["role"] = "student"
    assert c.post("/topics/1/delete").status_code == 403
    assert c.get("/topics/1/test").status_code == 200 and c.get("/").status_code == 200

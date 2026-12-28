import json, os, anthropic

def ask(prompt, max_tokens=8000):
    r = anthropic.Anthropic().messages.create(
        model=os.getenv("AI_MODEL", "claude-sonnet-5-6"), max_tokens=max_tokens,
        messages=[{"role": "user", "content": prompt}])
    if r.stop_reason == "max_tokens":
        raise ValueError("AI reply was cut off; use fewer subtopics")
    return "".join(b.text for b in r.content if b.type == "text")

def ask_json(prompt):
    t = ask(prompt + "\nReturn only valid JSON.")
    return json.loads(t[t.find("["):t.rfind("]") + 1])

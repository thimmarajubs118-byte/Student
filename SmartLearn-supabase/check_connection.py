import os, urllib.request
from dotenv import load_dotenv
load_dotenv()
req = urllib.request.Request(os.environ["SUPABASE_URL"] + "/auth/v1/health",
                             headers={"apikey": os.environ["SUPABASE_PUBLISHABLE_KEY"]})
print("Connected:", urllib.request.urlopen(req, timeout=15).status == 200)

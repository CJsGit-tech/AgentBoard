import unittest

from app.quality import apply, initial, verified
from app.store import Problem


class QualityRules(unittest.TestCase):
    def setUp(self):
        self.data = initial()
        self.start = dict(type="start", template="default", kind="Feature", version="1", time="2026-12-15")
        apply(self.data, self.start, "Human", human=True)
        self.feature = self.data["runs"][0]
        self.run = self.feature["id"]
        self.ready = [i["prerequisite"] for i in self.feature["items"]]

    def human(self, op, **args):
        apply(self.data, dict(type=op, run=self.run, **args), "Human", human=True)

    def agent(self, op, **args):
        apply(self.data, dict(type=op, run=self.run, **args), "Codex")

    def test_skip_retry_and_separate_outcomes(self):
        first, second = self.feature["items"]
        self.human("preflight", ready=self.ready[:1])
        self.agent("check", item=first["id"], status="Pass", note="Observed launch")
        self.assertEqual(("Skipped", "Skipped"), (second["agent"], second["human"]))
        self.human("retry", ready=self.ready)
        self.assertEqual(("Pass","N/A","Pending"),(first["agent"],first["human"],second["human"]))
        with self.assertRaises(Problem):
            self.human("check", item=second["id"], status="Fail")
        self.human("check", item=second["id"], status="Fail", note="No change")
        self.agent("check", item=second["id"], status="Pass", note="Simulator")
        self.assertFalse(verified(self.feature))
        self.assertEqual(second["humanNote"], "No change")
        self.human("check", item=second["id"], status="Pass")
        self.assertTrue(verified(self.feature))
        self.agent("impact",items=[first["id"]],note="Launch changed")
        self.assertFalse(verified(self.feature))
        self.human("confirm",items=[first["id"]])
        self.assertEqual((first["agent"],second["human"]),("Recheck","Pass"))

    def test_release_cannot_bypass_feature_checks_or_human(self):
        for fields in [dict(links=[]),dict(links=[self.run],version="2")]:
            with self.assertRaises(Problem):
                apply(self.data,{**self.start,"kind":"Release",**fields},"Human",human=True)
        apply(self.data,dict(self.start,kind="Release",links=[self.run]),"Human",human=True)
        release=self.data["runs"][0]
        for r in (release,self.feature):
            self.run=r["id"]
            self.human("preflight",ready=[i["prerequisite"] for i in r["items"]])
            for i in r["items"]:
                self.agent("check",item=i["id"],status="Pass",note="Evidence")
                if i["human"]!="N/A":
                    self.human("check",item=i["id"],status="Pass")
            if r is release:
                with self.assertRaises(Problem):
                    self.human("approve")
        self.run=release["id"]
        with self.assertRaises(Problem):
            self.agent("approve")
        self.human("approve")
        self.assertTrue(release["approved"])
        self.run=self.feature["id"]
        with self.assertRaises(Problem):
            self.human("preflight",ready=[])

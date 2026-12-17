import importlib.util
import unittest
from pathlib import Path
s=importlib.util.spec_from_file_location("bt",Path(__file__).with_name("backtrack-wiktionary-evidence.py"))
m=importlib.util.module_from_spec(s); s.loader.exec_module(m)

class Tests(unittest.TestCase):
    def test_accent(self):
        self.assertEqual(m.classify("UK, US"),["british_uk"])
        self.assertEqual(m.classify("Standard Southern British"),["british_uk"])
        self.assertEqual(m.classify("Received Pronunciation, UK"),["explicit_rp","british_uk"])
        self.assertEqual(m.classify("RP"),["explicit_rp"])
        self.assertNotIn("explicit_rp",m.classify("non-RP"))
        self.assertEqual(m.classify("IPA(key):"),["unlabelled"])
        self.assertEqual(m.classify("General American"),["other_labelled"])
    def test_valid_ipa(self):
        for good in ["/əˈbjuːz/","[t͡ʃ]","/ˈkʌm ɪn/"]: self.assertTrue(m.valid_ipa(good),good)
        for bad in ["[1]","/https://example.com/","/x<ref>/","/archive.org/","[edit]"]:
            self.assertFalse(m.valid_ipa(bad),bad)
    def test_parse(self):
        h='<h2>English</h2><h3>Etymology 1</h3><h4>Pronunciation</h4><ul><li>(UK) IPA(key): <span class="IPA">/a/</span><sup>[1]</sup>; (General American) IPA(key): <span class="IPA">/æ/</span></li><li>(Received Pronunciation) <span class="IPA">/ɑː/</span></li></ul><h4>Noun</h4><ol><li>Alternative form of Aeneas.</li></ol><h2>French</h2><h3>Pronunciation</h3><ul><li><span class="IPA">/e/</span></li></ul>'
        e=m.parse_html(h); self.assertEqual(len(e),1)
        r=list(m.records({"entries":e}))
        self.assertEqual([i["categories"] for i in r],[["british_uk"],["other_labelled"],["explicit_rp"]])
        self.assertEqual([(a,b) for a,b,c in m.gloss_links({"entries":e})],[("Aeneas","gloss_variant")])
    def test_candidates(self):
        for word,inventory,expected in [
            ("doeth",{"do","doeth"},"do"),("wound",{"wound","wind"},"wind"),
            ("children",{"children","child"},"child"),("cæsar's",{"cæsar's","cæsar"},"cæsar"),
            ("cæsar's",{"cæsar's","cæsar"},"Caesar's"),("abed-nego",{"abed-nego"},"Abednego"),
            ("abed-nego",{"abed-nego"},"Abed Nego"),("abed-nego",{"abed-nego"},"nego"),
            ("householder",{"house","holder","householder"},"house holder")]:
            self.assertIn(expected,m.plan(word,{},inventory),(word,expected))
    def test_legacy_reclassification(self):
        a={"entries":[{"rp":[{"accent":"UK, US","ipa":["/eɪ/","[1]"]}],"other":[{"accent":"Received Pronunciation","ipa":["/ɑː/"]}]}]}
        e=m.enrich(a,"first_pass","a")
        self.assertEqual(m.flags(e),{"explicit_rp","british_uk"})
        self.assertEqual(e["records"][0]["ipa"],["/eɪ/"])
        self.assertEqual(e["records"][0]["raw_ipa"],["/eɪ/","[1]"])

if __name__=="__main__": unittest.main()

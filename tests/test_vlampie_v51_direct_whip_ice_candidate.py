import importlib.util
import pathlib
import unittest
from unittest.mock import patch
p=pathlib.Path(__file__).resolve().parents[1]/'scripts/vlampie-v51/video-direct-whip-ice-candidate.py'
s=importlib.util.spec_from_file_location('ice5',p);m=importlib.util.module_from_spec(s);s.loader.exec_module(m)
class IceCandidateTests(unittest.TestCase):
 def test_unsigned_or_different_source_never_patched(self):
  with self.assertRaises(ValueError):m.patch_whip(b'foreign')
 def test_exact_attributes_precede_integrity_and_tiebreaker_is_initialized_once(self):
  raw=b'    STUN_ATTR_USERNAME                  = 0x0006,\n    AVLFG rnd;\n    snprintf(whip->ice_ufrag_local, sizeof(whip->ice_ufrag_local),\n    /* Write the use-candidate attribute */\n    /* Build and update message integrity */'
  with patch.object(m,'WHIP_SHA',m.hashlib.sha256(raw).hexdigest()):out=m.patch_whip(raw).decode()
  self.assertIn('STUN_ATTR_PRIORITY                  = 0x0024',out);self.assertIn('STUN_ATTR_ICE_CONTROLLING           = 0x802A',out)
  self.assertLess(out.index('avio_wb64(pb, whip->ice_controlling_tie_breaker)'),out.index('Build and update message integrity'))
  self.assertEqual(out.count('ice_controlling_tie_breaker ='),1);self.assertNotIn('handshake_timeout',out)
 def test_duplicate_anchor_is_not_silently_modified(self):
  raw=b'    AVLFG rnd;\n    AVLFG rnd;'
  with patch.object(m,'WHIP_SHA',m.hashlib.sha256(raw).hexdigest()),self.assertRaises(ValueError):m.patch_whip(raw)
if __name__=='__main__':unittest.main()

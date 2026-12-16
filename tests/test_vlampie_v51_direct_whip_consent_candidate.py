import importlib.util,pathlib,unittest,hashlib
from unittest.mock import patch
p=pathlib.Path(__file__).resolve().parents[1]/'scripts/vlampie-v51/video-direct-whip-consent-candidate.py';s=importlib.util.spec_from_file_location('consent8',p);m=importlib.util.module_from_spec(s);s.loader.exec_module(m)
class ConsentTests(unittest.TestCase):
 def test_different_or_unsigned_source_refused(self):
  with self.assertRaises(ValueError):m.patch_consent(b'foreign')
 def test_only_existing_response_handler_is_added_without_timeout_crypto_or_rtp_changes(self):
  b=('sentinel-before\n'+m.BEFORE+'\nunchanged-DTLS\nunchanged-HMAC\nunchanged-timeout').encode()
  with patch.object(m,'ICE_WHIp_SHA',hashlib.sha256(b).hexdigest()):r=m.patch_consent(b)
  self.assertEqual(r.decode().replace(m.AFTER,m.BEFORE).encode(),b);self.assertEqual(r.count(b'ice_handle_binding_request'),1);self.assertIn(b'goto end;',r)
 def test_ambiguous_second_media_branch_refused(self):
  b=(m.BEFORE+m.BEFORE).encode()
  with patch.object(m,'ICE_WHIp_SHA',hashlib.sha256(b).hexdigest()),self.assertRaises(ValueError):m.patch_consent(b)
if __name__=='__main__':unittest.main()

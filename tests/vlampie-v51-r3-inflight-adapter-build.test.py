"""Synthetic byte-preservation tests, never a production authority double."""
import importlib.util
import pathlib
import tempfile
import unittest
from unittest import mock

ROOT=pathlib.Path(__file__).resolve().parents[1]
s=importlib.util.spec_from_file_location('r3_inflight_builder',ROOT/'scripts/vlampie-v51/video-r3-build-inflight-adapter.py');m=importlib.util.module_from_spec(s);s.loader.exec_module(m)


class Derivative(unittest.TestCase):
    def test_only_one_branch_and_the_reviewed_helper_can_change(self):
        raw=('// LOCAL inert fixture\nfunction nativeR3ScopeBinding(){}\n'+m.BEFORE+'\n// retained dependency\n').encode();helper=m.HELPER.read_bytes()
        with mock.patch.object(m,'ORIGINAL_SHA',m.sha(raw)):
            value=m.derive(raw,helper).decode();self.assertEqual(value.count(m.AFTER),1);self.assertEqual(value.count('function nativeInflightBackoff('),1);self.assertIn('// retained dependency',value)
            suffix=value[value.index('\n// Exact R3 local-rejection'):]
            self.assertEqual(value.removesuffix(suffix).replace(m.AFTER,m.BEFORE).encode(),raw)
            for other in [raw+b'changed',raw.replace(m.BEFORE.encode(),b'unknown')]:
                with self.assertRaises(ValueError):m.derive(other,helper)
            with self.assertRaises(ValueError):m.derive(raw,b'foreign helper')

    def test_existing_destination_or_foreign_original_never_gets_overwritten(self):
        with tempfile.TemporaryDirectory() as root:
            p=pathlib.Path(root);old=p/'old.mjs';old.write_bytes(b'LOCAL foreign');dest=p/'existing';dest.mkdir();(dest/'keep').write_bytes(b'unchanged')
            with self.assertRaises(ValueError):m.build(old,dest)
            with self.assertRaises(ValueError):m.build(old,p/'new')
            self.assertEqual((dest/'keep').read_bytes(),b'unchanged');self.assertFalse((p/'new').exists())


if __name__=='__main__':unittest.main()

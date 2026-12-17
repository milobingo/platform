import hashlib
import importlib.util
import pathlib
import tempfile
import subprocess
import unittest
from unittest import mock

ROOT=pathlib.Path(__file__).resolve().parents[1]
SPEC=importlib.util.spec_from_file_location('r4_alias_builder',ROOT/'scripts/vlampie-v51/video-r4-build-artifact-alias.py')
M=importlib.util.module_from_spec(SPEC);SPEC.loader.exec_module(M)


class AliasBuilder(unittest.TestCase):
    def test_exact_pinned_actual_source_refuses_other_input(self):
        self.assertEqual(M.ORIGINAL,'bf0025e61614c7260ee95b69c31638a071e2fae54df0dbcd3184a7e5a18e6474')
        with self.assertRaises(ValueError):M.derive(b'not the actual immutable adapter')

    def test_only_reviewed_write_changes_and_inverse_preserves_all_other_logic(self):
        raw=('#!/usr/bin/env node\n// original guards, expiry, journal and dependencies\n'+M.BEFORE+'\n// preserve after').encode()
        with mock.patch.object(M,'ORIGINAL',hashlib.sha256(raw).hexdigest()):
            value=M.derive(raw)
            self.assertEqual(value.decode().replace(M.PREFIX,'',1).replace(M.AFTER,M.BEFORE).encode(),raw)
            self.assertTrue(value.startswith(b'#!/usr/bin/env node\n'))
            with self.assertRaises(ValueError):M.derive(raw+b'\n')

    def test_new_bundle_private_exact_and_never_overwrites(self):
        raw=('#!/usr/bin/env node\n'+M.BEFORE).encode()
        with tempfile.TemporaryDirectory() as name:
            root=pathlib.Path(name);root.chmod(0o700);old=root/'old.mjs';old.write_bytes(raw)
            resource=root/M.VENDOR_RESOURCE;resource.parent.mkdir(mode=0o700,parents=True)
            vendor=(ROOT/'scripts/vlampie-v5'/M.VENDOR_RESOURCE).read_bytes();resource.write_bytes(vendor)
            with mock.patch.object(M,'ORIGINAL',hashlib.sha256(raw).hexdigest()):
                result=M.build(old,root/'new')
                self.assertEqual(result['processesStarted'],0)
                self.assertEqual(old.read_bytes(),raw)
                self.assertEqual((root/'new'/M.VENDOR_RESOURCE).read_bytes(),vendor)
                self.assertEqual(resource.read_bytes(),vendor)
                self.assertEqual(result['geometryResourceSha256'],M.VENDOR_SHA)
                for row in result['files']:
                    p=root/'new'/row['path'];self.assertEqual(p.stat().st_mode&0o777,0o600)
                    self.assertEqual(hashlib.sha256(p.read_bytes()).hexdigest(),row['sha256'])
                subprocess.run(['node','--check',str(root/'new/adapter.mjs')],check=True,capture_output=True)
                with self.assertRaises(ValueError):M.build(old,root/'new')

    def test_missing_or_changed_relative_vendor_manifest_refuses_before_new_bundle(self):
        raw=('#!/usr/bin/env node\n'+M.BEFORE).encode()
        with tempfile.TemporaryDirectory() as name:
            root=pathlib.Path(name);root.chmod(0o700);old=root/'old.mjs';old.write_bytes(raw)
            with mock.patch.object(M,'ORIGINAL',hashlib.sha256(raw).hexdigest()):
                with self.assertRaises(FileNotFoundError):M.build(old,root/'missing')
                self.assertFalse((root/'missing').exists())
                resource=root/M.VENDOR_RESOURCE;resource.parent.mkdir(mode=0o700,parents=True);resource.write_bytes(b'changed source')
                with self.assertRaises(ValueError):M.build(old,root/'changed')
                self.assertFalse((root/'changed').exists())


if __name__=='__main__':unittest.main()

import hashlib
import importlib.util
import pathlib
import unittest
from unittest import mock

ROOT=pathlib.Path(__file__).resolve().parents[1]
SPEC=importlib.util.spec_from_file_location('r4_alias_fault',ROOT/'scripts/vlampie-v51/prepare-r4-artifact-alias-fault-tools.py')
M=importlib.util.module_from_spec(SPEC);SPEC.loader.exec_module(M)


class AliasFault(unittest.TestCase):
    def sources(self):
        end=("def validate_argv(role,args):\n"+M.ARGV_ANCHOR.decode()+"\ndef required_files(row):\n"+M.FILES_ANCHOR.decode()+"    return []\n").encode()
        common=("PIN='"+M.sha(end)+"'\n").encode();recovery=M.OLD_FAULT+b'\n'
        return end,common,recovery

    def derive(self):
        old=self.sources()
        with mock.patch.object(M,'END_SHA',M.sha(old[0])),mock.patch.object(M,'COMMON_SHA',M.sha(old[1])),mock.patch.object(M,'RECOVERY_SHA',M.sha(old[2])):
            return old,M.derive(*old)

    def test_derivative_inverse_is_exact_and_preserves_original_jpeg_guard(self):
        old,new=self.derive()
        self.assertEqual(new[0].replace(M.ARGV_INSERT,b'',1).replace(M.FILES_INSERT,b'',1),old[0])
        self.assertEqual(new[1].replace(M.sha(new[0]).encode(),M.sha(old[0]).encode()),old[1])
        self.assertEqual(new[2].replace(M.NEW_FAULT,M.OLD_FAULT),old[2])

    def test_only_exact_adapter_argv_is_admitted_by_new_branch(self):
        _,new=self.derive();ns={'NODE':'node','RUNTIME':pathlib.Path('/runtime'),'pathlib':pathlib}
        class Legacy:
            def validate_argv(self,role,args):raise ValueError('unchanged legacy refused')
        ns['helper']=lambda name:Legacy();exec(compile(new[0],'<pure guard>','exec'),ns)
        args=['node',M.ADAPTER,'/runtime/private/adapter.json'];ns['validate_argv']('adapter',args)
        for changed in [['node',M.ADAPTER+'-foreign','/runtime/private/adapter.json'],['node',M.ADAPTER,'/runtime/private/other.json'],args+['--extra']]:
            with self.assertRaises(ValueError):ns['validate_argv']('adapter',changed)
        files=ns['required_files']({'role':'adapter','argv':args})
        self.assertEqual(files,[(pathlib.Path(M.ADAPTER),False),(pathlib.Path(M.HELPER),False),(pathlib.Path(args[2]),True)])

    def test_wrong_original_source_hash_fails_closed(self):
        with self.assertRaises(ValueError):M.derive(*self.sources())

    def test_recovery_keeps_actual_manifest_argv_and_only_changes_root(self):
        old,new=self.derive();self.assertEqual(new[2].count(M.NEW_FAULT),1)
        self.assertNotIn(M.OLD_FAULT,new[2]);self.assertEqual(new[2].replace(M.NEW_FAULT,M.OLD_FAULT),old[2])
        self.assertTrue(M.NEW_ROOT.endswith('v3-artifact-alias-20261217'))


if __name__=='__main__':unittest.main()

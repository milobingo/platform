import importlib.util
import pathlib
import textwrap
import unittest
from unittest import mock

ROOT=pathlib.Path(__file__).resolve().parents[1]
S=importlib.util.spec_from_file_location('lease_recovery',ROOT/'scripts/vlampie-v51/prepare-r4-sidecar-lease-recovery.py')
M=importlib.util.module_from_spec(S);S.loader.exec_module(M)


def require(ok,message):
    if not ok:raise ValueError(message)


class Lease(unittest.TestCase):
    def test_exact_ten_second_clock_boundary_and_real_kernel_exit_required(self):
        ns={'require':require};exec(M.FUNCTION,ns);f=ns['require_expired_local_adapter_lease']
        s={'at':1000,'kernelExitConfirmed':True};f(s,11000)
        for value,at in [(s,10999),({'at':1000,'kernelExitConfirmed':False},11000),({'at':True,'kernelExitConfirmed':True},11000)]:
            with self.assertRaises(ValueError):f(value,at)

    def test_adapter_only_gate_precedes_spawn_and_revalidates_current_checkpoint(self):
        calls=[];ns={'role':'adapter','stop':{'at':1000},'milliseconds':lambda:11000,'request':{'deadlineAt':91000},
            'metadata':{},'scope':{},'row':{},'require':require,
            'require_expired_local_adapter_lease':lambda *args:calls.append('lease'),
            'validate_request':lambda *args:calls.append('freshness')}
        exec(textwrap.dedent(M.SPAWN_INSERT.decode()),ns);self.assertEqual(calls,['lease','freshness'])
        for role in ['native','programme']:
            calls.clear();ns['role']=role;exec(textwrap.dedent(M.SPAWN_INSERT.decode()),ns);self.assertEqual(calls,[])

    def test_stale_checkpoint_or_extended_original_budget_never_reaches_spawn(self):
        ns={'role':'adapter','stop':{'at':1000},'milliseconds':lambda:11000,'request':{'deadlineAt':91001},
            'metadata':{},'scope':{},'row':{},'require':require,'require_expired_local_adapter_lease':lambda *args:None,
            'validate_request':lambda *args:None}
        with self.assertRaises(ValueError):exec(textwrap.dedent(M.SPAWN_INSERT.decode()),ns)
        def stale(*args):raise ValueError('Real validate_request rejected stale checkpoint')
        ns['request']['deadlineAt']=91000;ns['validate_request']=stale
        with self.assertRaises(ValueError):exec(textwrap.dedent(M.SPAWN_INSERT.decode()),ns)

    def test_derivation_inverse_is_exact_no_timing_or_authority_rewrites(self):
        source=M.FUNCTION_ANCHOR+b'    pass\n'+M.SPAWN_ANCHOR+b'\n'
        with mock.patch.object(M,'SOURCE_SHA',M.sha(source)):
            changed=M.derive(source)
            self.assertEqual(changed.replace(M.FUNCTION,b'',1).replace(M.SPAWN_INSERT,b'',1),source)
        with self.assertRaises(ValueError):M.derive(source)


if __name__=='__main__':unittest.main()

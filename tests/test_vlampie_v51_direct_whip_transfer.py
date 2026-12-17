import base64
import gzip
import hashlib
import importlib.util
import os
import pathlib
import tempfile
import unittest
from unittest import mock

PATH=pathlib.Path(__file__).resolve().parents[1]/'scripts/vlampie-v51/video-direct-whip-transfer.py'
spec=importlib.util.spec_from_file_location('v51_transfer',PATH);m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m)

class Transfer(unittest.TestCase):
    def test_exact_once_chunks_and_bounded_streaming_gzip_hash(self):
        data=b'local-transfer-fixture-only'*400;packed=gzip.compress(data,mtime=0)
        with tempfile.TemporaryDirectory()as d:
            root=pathlib.Path(d);root.chmod(0o700)
            with mock.patch.object(m,'ROOT',root),mock.patch.object(m,'OWNER',os.getuid()),mock.patch.object(m,'BINARY_BYTES',len(data)),mock.patch.object(m,'BINARY_SHA',m.sha(data)):
                value=m.receive_chunk(0,[base64.b64encode(packed).decode()],m.sha(packed));self.assertFalse(value['executed'])
                with self.assertRaises(FileExistsError):m.receive_chunk(0,[base64.b64encode(packed).decode()],m.sha(packed))
                result=m.finish(len(packed),m.sha(packed));self.assertEqual((root/'ffmpeg-candidate4').read_bytes(),data);self.assertFalse(result['gpuUsed']);self.assertFalse(result['whipSessionStarted'])
                self.assertEqual((root/'ffmpeg-candidate4').stat().st_mode&0o777,0o700)

    def test_wrong_hash_offset_size_owner_or_symlink_never_writes(self):
        with tempfile.TemporaryDirectory()as d:
            root=pathlib.Path(d);root.chmod(0o700);parts=[base64.b64encode(b'abc').decode()]
            with mock.patch.object(m,'ROOT',root),mock.patch.object(m,'OWNER',os.getuid()):
                for offset,pieces,digest in [(1,parts,m.sha(b'abc')),(0,parts,'a'*64),(0,['x'*3001],'a'*64),(0,[base64.b64encode(b'a'*(m.CHUNK_BYTES+1)).decode()],'a'*64)]:
                    with self.assertRaises((ValueError,TypeError)):m.receive_chunk(offset,pieces,digest)
                root.chmod(0o755)
                with self.assertRaises(ValueError):m.receive_chunk(0,parts,m.sha(b'abc'))
                root.chmod(0o700)
                with mock.patch.object(m,'OWNER',os.getuid()+1),self.assertRaises(ValueError):m.directory()
                alias=root/'alias';alias.symlink_to(root)
                with mock.patch.object(m,'ROOT',alias),self.assertRaises(ValueError):m.directory()
            self.assertFalse((root/'chunk-0.bin').exists())

    def test_decompression_bomb_or_wrong_binary_is_rejected_before_binary_creation(self):
        data=b'a'*10000;packed=gzip.compress(data,mtime=0)
        with tempfile.TemporaryDirectory()as d:
            root=pathlib.Path(d);root.chmod(0o700)
            with mock.patch.object(m,'ROOT',root),mock.patch.object(m,'OWNER',os.getuid()),mock.patch.object(m,'BINARY_BYTES',100):
                m.receive_chunk(0,[base64.b64encode(packed).decode()],m.sha(packed))
                with self.assertRaises(ValueError):m.finish(len(packed),m.sha(packed))
                self.assertFalse((root/'ffmpeg-candidate4').exists())

if __name__=='__main__':unittest.main()

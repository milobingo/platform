#!/usr/bin/env python3
"""Read-only fixed-source NTPv4 query. Never sets a clock or configures a service.

Timestamp equations: IETF RFC 5905 sections 8, 9.1, 10 and 11.2.
https://www.rfc-editor.org/rfc/rfc5905.html
This is an unauthenticated diagnostic client, not NTS or clock discipline.
"""
import json
import socket
import struct
import time

HOST = 'time.cloudflare.com'
IP = '162.159.200.123'
NTP_EPOCH = 2208988800
SOURCE = 'https://www.rfc-editor.org/rfc/rfc5905.html'


def timestamp(packet, offset):
    seconds, fraction = struct.unpack('!II', packet[offset:offset + 8])
    return seconds - NTP_EPOCH + fraction / (1 << 32)


def request_at(sent_at):
    value = sent_at + NTP_EPOCH
    seconds = int(value)
    packet = bytearray(48)
    packet[0] = 0x23  # version 4, client mode 3
    packet[40:48] = struct.pack('!II', seconds, int((value - seconds) * (1 << 32)))
    return packet


def parse_reply(request, reply, peer, t1, t4, elapsed):
    if len(request) != 48 or len(reply) != 48 or peer != (IP, 123):
        raise ValueError('packet_size_or_peer')
    leap, version, mode = reply[0] >> 6, (reply[0] >> 3) & 7, reply[0] & 7
    stratum, precision = reply[1], struct.unpack('!b', reply[3:4])[0]
    if version != 4 or mode != 4 or leap == 3 or not 1 <= stratum <= 15 or not -40 <= precision <= 0 or reply[24:32] != request[40:48]:
        raise ValueError('packet_header_or_origin')
    if abs(timestamp(request, 40) - t1) > .00001:
        raise ValueError('request_timestamp')
    reference, t2, t3 = timestamp(reply, 16), timestamp(reply, 32), timestamp(reply, 40)
    root_delay = struct.unpack('!i', reply[4:8])[0] / 65536
    dispersion = struct.unpack('!I', reply[8:12])[0] / 65536
    delay = (t4 - t1) - (t3 - t2)
    offset = ((t2 - t1) + (t3 - t4)) / 2
    if not 0 <= delay <= 2 or t3 < t2 or t2 <= 0 or reference <= 0 or reference > t3 or t3 - reference > 86400 or max(abs(t3 - t1), abs(t3 - t4)) > 10 or abs((t4 - t1) - elapsed) > .005 or not -1 <= root_delay <= 4 or not 0 <= dispersion <= 4:
        raise ValueError('packet_timing_or_distance')
    # Full path asymmetry range plus advertised root distance, precision,
    # 1 ms local timestamp margin and 15 ppm drift during this exchange.
    error = delay / 2 + max(0, root_delay) / 2 + dispersion + 2 * (2 ** precision) + .001 + .000015 * elapsed
    return {'valid': True, 'server': HOST, 'serverIp': IP, 'version': version,
            'mode': mode, 'leap': leap, 'stratum': stratum,
            'precisionExponent': precision, 'rootDelayMs': root_delay * 1000,
            'rootDispersionMs': dispersion * 1000,
            'referenceIdHex': reply[12:16].hex(), 'referenceAtMs': reference * 1000,
            'sentAtMs': t1 * 1000, 'receivedAtMs': t4 * 1000,
            'serverReceiveAtMs': t2 * 1000, 'serverTransmitAtMs': t3 * 1000,
            'roundTripMs': delay * 1000, 'monotonicElapsedMs': elapsed * 1000,
            'serverMinusLocalMs': offset * 1000, 'errorBoundMs': error * 1000,
            'lowerMs': (offset - error) * 1000, 'upperMs': (offset + error) * 1000,
            'originateMatches': True, 'requestHex': bytes(request).hex(),
            'replyHex': reply.hex()}


def query():
    measurements = []
    for attempt in range(3):
        sock = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        sock.settimeout(1.0)
        try:
            t1, start = time.time(), time.monotonic()
            request = request_at(t1)
            sock.sendto(request, (IP, 123))
            reply, peer = sock.recvfrom(1024)
            t4, elapsed = time.time(), time.monotonic() - start
            measurements.append({'attempt': attempt, **parse_reply(request, reply, peer, t1, t4, elapsed)})
        except Exception as error:
            measurements.append({'attempt': attempt, 'valid': False,
                                 'reason': str(error) if isinstance(error, ValueError) else type(error).__name__})
        finally:
            sock.close()
    valid = [item for item in measurements if item['valid']]
    return {'version': 1, 'method': 'read-only-ntpv4-client', 'source': SOURCE,
            'authenticated': False, 'systemClockChanged': False,
            'networkConfigurationChanged': False, 'measurements': measurements,
            'passed': len(valid) == 3,
            'serverMinusLocalLowerMs': min((item['lowerMs'] for item in valid), default=None),
            'serverMinusLocalUpperMs': max((item['upperMs'] for item in valid), default=None),
            'measuredAt': int(time.time() * 1000)}


if __name__ == '__main__':
    print(json.dumps(query()))

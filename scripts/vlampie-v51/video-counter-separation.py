#!/usr/bin/env python3
"""Derive public counter separation from an existing recording observation.

Reads one JSON file; no media, API, credentials, processes or GPU operations.
Only selected numeric counters and fixed metric labels enter the report.
"""
import argparse
import collections
import datetime
import hashlib
import json
import math
import pathlib

COUNTERS = ['canvas', 'frameCallbacks', 'sender.framesEncoded', 'sender.totalEncodeTime',
            'sender.bytesSent', 'sender.nackCount', 'sender.pliCount',
            'receiver.framesReceived', 'receiver.framesDecoded', 'receiver.framesDropped',
            'receiver.freezeCount', 'receiver.totalFreezesDuration', 'receiver.packetsLost',
            'receiver.bytesReceived', 'htmlVideo.totalVideoFrames', 'htmlVideo.droppedVideoFrames']


def numeric(value):
    return type(value) in (int, float) and math.isfinite(value)


def video(row, side):
    return next((track for track in row.get(side, {}).get('tracks', []) if track.get('kind') == 'video'), {})


def counter(row, name):
    if name == 'canvas':
        value = row.get('sourceState', {}).get('frames')
    elif name == 'frameCallbacks':
        value = row.get('sample', {}).get('frames')
    else:
        kind, key = name.split('.')
        if kind == 'htmlVideo':
            value = row.get('sample', {}).get('hlsPlaybackQuality', {}).get(key)
        else:
            value = video(row, 'sourceState' if kind == 'sender' else 'sample').get(key)
    return value if numeric(value) else None


def iso(at):
    return datetime.datetime.fromtimestamp(at / 1000, datetime.timezone.utc).isoformat(timespec='milliseconds').replace('+00:00', 'Z')


def span(rows, start, end):
    selected = [row for row in rows if start <= (row['at'] - rows[0]['at']) / 1000 < end]
    if len(selected) < 2:
        return {'samples': len(selected), 'measured': False}
    first, last = selected[0], selected[-1]
    seconds = (last['at'] - first['at']) / 1000
    result = {'samples': len(selected), 'firstAt': first['at'], 'lastAt': last['at'],
              'firstUtc': iso(first['at']), 'lastUtc': iso(last['at']), 'seconds': seconds,
              'counters': {}}
    for name in COUNTERS:
        values = [counter(row, name) for row in selected]
        present = [value for value in values if value is not None]
        resets = sum(b < a for a, b in zip(present, present[1:]))
        metric = {'availableSamples': len(present), 'counterResets': resets}
        if values[0] is not None and values[-1] is not None:
            metric.update(first=values[0], last=values[-1], delta=values[-1] - values[0],
                          perSecond=(values[-1] - values[0]) / seconds if seconds > 0 and not resets else None)
        result['counters'][name] = metric
    reasons = collections.Counter(video(row, 'sourceState').get('qualityLimitationReason') for row in selected)
    result['qualityLimitationReasonSamples'] = {key: reasons[key] for key in ['none', 'cpu', 'bandwidth', 'other'] if reasons[key]}
    result['unrecognizedQualityReasonSamples'] = sum(value for key, value in reasons.items() if key not in ['none', 'cpu', 'bandwidth', 'other'])
    before = video(first, 'sourceState').get('qualityLimitationDurations', {})
    after = video(last, 'sourceState').get('qualityLimitationDurations', {})
    result['qualityLimitationDurationDeltas'] = {key: after[key] - before[key] for key in ['none', 'cpu', 'bandwidth', 'other'] if numeric(before.get(key)) and numeric(after.get(key))}
    result['encoderImplementationReportedSamples'] = sum(video(row, 'sourceState').get('encoderImplementation') is not None for row in selected)
    result['powerEfficientEncoderReportedSamples'] = sum(type(video(row, 'sourceState').get('powerEfficientEncoder')) is bool for row in selected)
    result['senderInstantaneousFpsSamples'] = dict(sorted(collections.Counter(video(row, 'sourceState').get('framesPerSecond') for row in selected if numeric(video(row, 'sourceState').get('framesPerSecond'))).items()))
    jitter = sorted(video(row, 'sample')['jitter'] for row in selected if numeric(video(row, 'sample').get('jitter')))
    result['receiverJitterSeconds'] = {name: jitter[int((len(jitter) - 1) * fraction)] for name, fraction in [('p50', .5), ('p95', .95), ('max', 1)]} if jitter else None
    encoded = result['counters']['sender.framesEncoded'].get('delta', 0)
    encode_time = result['counters']['sender.totalEncodeTime'].get('delta')
    result['meanEncodeMsPerFrame'] = 1000 * encode_time / encoded if encoded > 0 and encode_time is not None else None
    decoded = result['counters']['receiver.framesDecoded'].get('delta')
    callbacks = result['counters']['frameCallbacks'].get('delta')
    result['decodedMinusFrameCallbacks'] = decoded - callbacks if decoded is not None and callbacks is not None else None
    return result


def analyse(value):
    rows = value.get('samples')
    if not isinstance(rows, list) or len(rows) < 2 or any(not numeric(row.get('at')) for row in rows) or any(b['at'] <= a['at'] for a, b in zip(rows, rows[1:])):
        raise ValueError('At least two chronological actual observations are required')
    return {'version': 1, 'sampleCount': len(rows),
            'twoDimensionalSamples': sum(row.get('source') == '2d' for row in rows),
            'threeDimensionalSamples': sum(row.get('source') == '3d' for row in rows),
            'receiverVideoTrackIdentityCount': len({row.get('videoTrackId') for row in rows if row.get('videoTrackId')}),
            'spans': {'all': span(rows, 0, math.inf), 'firstFiveMinutes': span(rows, 0, 300),
                      'afterFiveMinutes': span(rows, 300, math.inf)},
            'hardwareEncoderConclusion': 'unavailable; omitted stats do not identify the encoder',
            'presentation30fpsQualified': False, 'capacityTest': False,
            'mediaRuntimeStarted': False, 'authenticationChanged': False,
            'privacy': 'No network addresses, credentials, URLs, track identities or participant fields are copied'}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('input')
    args = parser.parse_args()
    raw = pathlib.Path(args.input).read_bytes()
    result = analyse(json.loads(raw))
    result.update(inputSha256=hashlib.sha256(raw).hexdigest(), inputBytes=len(raw),
                  derivationSha256=hashlib.sha256(pathlib.Path(__file__).read_bytes()).hexdigest())
    print(json.dumps(result, separators=(',', ':')))


if __name__ == '__main__':
    main()

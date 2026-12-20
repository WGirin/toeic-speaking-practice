"""문항 점수로 예상 토익스피킹 점수 범위와 레벨 계산 (대략, 공식 환산 아님).
사용: python3 -I estimate.py q01=3 q03=2 q07=2 q10=2 q11=4
  Q1~Q10은 0~3, Q11은 0~5. 11문항 전부면 범위 ±10, 일부(예: 평일 5문항)면 각 문항이 자기 유형을 대표한다고 보고 범위를 ±20으로 넓힘.
"""
import sys, json

PART = {'q01': 1, 'q02': 1, 'q03': 2, 'q04': 2, 'q05': 3, 'q06': 3, 'q07': 3, 'q08': 4, 'q09': 4, 'q10': 4, 'q11': 5}
WEIGHT = {1: 6, 2: 6, 3: 9, 4: 9, 5: 5}           # 실제 시험에서 유형별 만점 합 (총 35)
CURVE = [(0, 0), (0.20, 40), (0.30, 60), (0.40, 90), (0.53, 115), (0.65, 140), (0.80, 170), (0.93, 195), (1.0, 200)]
LEVELS = [(190, 8), (160, 7), (130, 6), (110, 5), (80, 4), (60, 3), (40, 2), (0, 1)]


def level(score):
    return next(l for s, l in LEVELS if score >= s)


def scale(r):
    for (x0, y0), (x1, y1) in zip(CURVE, CURVE[1:]):
        if r <= x1:
            return y0 + (y1 - y0) * (r - x0) / (x1 - x0)
    return 200


def estimate(scores):
    by_part = {}
    for k, v in scores.items():
        k = k.lower()
        mx = 5 if k == 'q11' else 3
        by_part.setdefault(PART[k], []).append(max(0, min(mx, float(v))) / mx)
    if not by_part:
        raise SystemExit('점수가 없어요')
    w = sum(WEIGHT[p] for p in by_part)
    ratio = sum(WEIGHT[p] * sum(fr) / len(fr) for p, fr in by_part.items()) / w
    mid = scale(ratio)
    full = len(scores) == 11
    half = 10 if full else 20
    lo = max(0, int(round((mid - half) / 10.0)) * 10)
    hi = min(200, int(round((mid + half) / 10.0)) * 10)
    return {
        'weighted_ratio': round(ratio, 3), 'score_mid': int(round(mid / 10.0)) * 10,
        'score_low': lo, 'score_high': hi, 'level': level(round(mid / 10.0) * 10),
        'level_range': sorted({level(lo), level(hi)}),
        'basis': f'{len(scores)}문항 기준 추정' + ('' if full else ' (유형별 1문항이라 범위를 넓게 잡음)'),
        'missing_types': [p for p in WEIGHT if p not in by_part],
        'note': '공식 환산표가 아닌 대략적인 추정치예요.',
    }


if __name__ == '__main__':
    sc = dict(a.split('=', 1) for a in sys.argv[1:])
    print(json.dumps(estimate(sc), ensure_ascii=False, indent=1))

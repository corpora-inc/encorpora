"""Reconstruct solutions using only the printed Discrete Mathematics problems."""
from fractions import Fraction
from itertools import combinations, permutations, product
from math import ceil, comb, perm
import re

SUPPORTED = frozenset("dm-" + name for name in """
vertex-degree degree-total edge-trails route-cost spanning-cost project-slack
stripe-count ranked-roles committee-count jump-recurrence binary-checks coin-greedy
truth-rows conditional-witness universal-test ballot-score runoff-transfer pairwise-vote
seat-quota remainder-seat divisor-seats share-envy equal-cut sealed-bids
""".split())


def reaches(edges, start):
    visited = {start}
    for _ in edges:
        for pair in edges:
            if visited.intersection(pair):
                visited.update(pair)
    return visited


def network(prompt, tree):
    costs = {pair: int(cost) for pair, cost in re.findall(r'([A-D]{2}) (\d+)', prompt)}
    assert set(costs) == {'AB', 'BD', 'AC', 'CD', 'AD'}
    if tree:
        return min(sum(costs[e] for e in subset)
                   for subset in combinations(costs, 3)
                   if ('must' not in prompt or 'AD' in subset)
                   and len(reaches(subset, 'A')) == 4)
    paths = ['A' + ''.join(middle) + 'D' for n in range(3)
             for middle in permutations('BC', n)]
    lengths = []
    for path in paths:
        pairs = [''.join(sorted(pair)) for pair in zip(path, path[1:])]
        if all(e in costs for e in pairs):
            lengths.append(sum(costs[e] for e in pairs))
    return costs['AD'] - min(lengths) if 'save' in prompt else min(lengths)


def solve(public):
    key = public['templateId']
    if key not in SUPPORTED or public['response']['kind'] != 'number':
        raise ValueError(key)
    p = public['prompt'].replace('$', '')
    nums = list(map(int, re.findall('[0-9]+', p)))
    if key == 'dm-vertex-degree':
        pairs = re.findall(r'[A-F]{2}', p)
        if 'degree' in p:
            return ''.join(pairs).count(p[-2])
        start, end = re.search('from ([A-F]) to ([A-F])', p).groups()
        return next(n for n in range(1, 6) if any(end in reaches(s, start)
                    for s in combinations(pairs, n)))
    if key == 'dm-degree-total':
        if 'sixth' in p:
            return 2 * nums[0] - sum(nums[1:])
        return Fraction(sum(nums), 2)
    if key == 'dm-edge-trails':
        n, = nums
        return ceil(n / 2) * (2 if 'odd' in p else 1)
    if key in {'dm-route-cost', 'dm-spanning-cost'}:
        return network(p, key == 'dm-spanning-cost')
    if key == 'dm-project-slack':
        a, b, c, d = nums
        finish = max(a+b+d, a+c+d)
        return finish - (a+b+d) if 'late' in p else finish
    if key == 'dm-stripe-count':
        n, = nums
        return perm(n, 3) + (perm(n, 2) if 'may match' in p else 0)
    if key in {'dm-committee-count', 'dm-ranked-roles'}:
        fixed = int('Lee' in p)
        if 'teams' in p:
            k, n = nums
            return comb(n-fixed, k-fixed)
        n, k = nums
        return perm(n-fixed, k-fixed)
    if key == 'dm-jump-recurrence':
        n = nums[3] - (2 if 'final' in p else 0)
        return sum(comb(n-j, j) for j in range(n//2+1))
    if key == 'dm-binary-checks':
        n = nums[1]
        if 'largest' in p:
            return n.bit_length()
        values = list(range(1, n+1))
        checks = 0
        while values:
            i = (len(values)-1)//2
            checks += 1
            if values[i] == nums[2]:
                return checks
            values = values[:i] if values[i] > nums[2] else values[i+1:]
        raise ValueError(p)
    if key == 'dm-coin-greedy':
        coins, target = nums[:-1], nums[-1]
        best = [0]
        for v in range(1, target+1):
            best.append(1+min(best[v-c] for c in coins if c <= v))
        count = 0
        while target:
            target -= max(c for c in coins if c <= target)
            count += 1
        return count - (best[-1] if 'more' in p else 0)
    if key == 'dm-truth-rows':
        return 2**nums[0]*sum((a and b) if 'both' in p else (not a or b)
                             for a, b in product([False, True], repeat=2))
    if key == 'dm-conditional-witness':
        _, top, high, low = nums
        bad = [i for i in range(1, top+1) if i % low == 0 and i % high]
        return min(bad) if 'smallest' in p else len(bad)
    if key == 'dm-universal-test':
        _, top, k = nums
        bad = [x for x in range(1, top+1) if x*x > k*x]
        return bad[0] if 'first' in p else len(bad)
    if key == 'dm-ballot-score':
        if 'majority' in p:
            return sum(nums)//2+1
        return sum(a*b for a, b in zip(nums[:3], nums[3:]))
    if key == 'dm-runoff-transfer':
        a, b, c, moved = nums
        assert min(a, b) > c and max(a, b) * 2 <= a+b+c
        return a+moved if 'does A' in p else sum((a, b, c))-a-moved
    if key == 'dm-pairwise-vote':
        ballots = re.findall(r'(\d+) (?:voters )?rank ([ABC] [ABC] [ABC])', p)
        assert len(ballots) == 3
        votes = sum(int(n) for n, rank in ballots if rank.index('C') < rank.index('A'))
        return abs(2*votes-sum(nums)) if 'margin' in p else votes
    if key == 'dm-seat-quota':
        a, total, seats = nums
        q = Fraction(a*seats, total)
        return ceil(q) if 'upper' in p else q
    if key == 'dm-remainder-seat':
        quotas = list(map(Fraction, re.findall(r'\d+\.\d+', p)))
        assert sum(quotas) == nums[-1]
        # Largest remainders minimizes total absolute rounding error.
        choices = [a for a in product(*[(int(q), ceil(q)) for q in quotas])
                   if sum(a) == nums[-1]]
        final = min(choices, key=lambda a: sum(abs(x-y) for x, y in zip(a, quotas)))
        return final[0 if 'does A' in p else 1]
    if key == 'dm-divisor-seats':
        totals = [sum(n//d for n in nums[:3]) for d in nums[3:]]
        return totals[0]-sum(totals[1:])
    if key == 'dm-share-envy':
        return Fraction(sum(nums), 3) if 'proportional' in p else max(nums)-nums[0]
    if key == 'dm-equal-cut':
        n, u, m, v, a, b = nums
        values = [Fraction(u, n)]*n + [Fraction(v, m)]*m
        cut = next(i for i in range(n+m) if sum(values[:i]) == sum(values[i:]))
        points = [a]*n + [b]*m
        return max(sum(points[:cut]), sum(points[cut:])) if 'get' in p else cut
    if key == 'dm-sealed-bids':
        low, high = nums
        surplus = high-Fraction(low+high, 2)
        return (low+surplus)/2 if 'net' in p else surplus
    raise ValueError(p)


def review_problem(problem):
    if solve(problem['public']) != Fraction(problem['answer']):
        raise ValueError(problem['public']['prompt'])


def self_test():
    prompt = 'Lengths in km are AB 3, BD 4, AC 2, CD 7, AD 5. '
    assert network(prompt, True) == 9
    assert network(prompt + 'AD must be included', True) == 10
    assert network(prompt, False) == 5

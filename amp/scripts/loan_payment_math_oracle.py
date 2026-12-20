"""Solve from the printed givens by composing the monthly balance function."""
from fractions import Fraction
import re

SUPPORTED = frozenset({'loan-payment-split'})


def solve(public):
    if public['templateId'] not in SUPPORTED or public['response']['kind'] != 'number':
        raise ValueError('Expected a numeric loan payment question')
    match = re.fullmatch(
        r'A loan starts at (\d+) dollars\. Each month, add ([\d.]+)% interest '
        r'to the unpaid balance, then pay (\d+) dollars\. (.+)', public['prompt'])
    if not match:
        raise ValueError(public['prompt'])
    start, percent, payment = map(Fraction, match.groups()[:3])
    factor = 1 + percent / 100
    after_one = start * factor - payment
    after_two = start * factor ** 2 - payment * (1 + factor)
    if not 0 < after_two < after_one < start:
        raise ValueError('Expected a shrinking loan')
    return {
        'How much interest does the second payment cover?': payment - (after_one - after_two),
        'How much does the second payment reduce the debt?': after_one - after_two,
        'How much is owed just after the second payment?': after_two,
    }[match[4]]


def review_problem(problem):
    result = solve(problem['public'])
    if result != Fraction(problem['answer']) or (result * 100).denominator != 1:
        raise ValueError('Incorrect payment split or fractional cent')


def self_test():
    prompt = ('A loan starts at 2000 dollars. Each month, add 1% interest '
              'to the unpaid balance, then pay 220 dollars. ')
    for question, amount in [
        ('How much interest does the second payment cover?', '18'),
        ('How much does the second payment reduce the debt?', '202'),
        ('How much is owed just after the second payment?', '1598'),
    ]:
        review_problem({'public': {'templateId': 'loan-payment-split',
                                  'response': {'kind': 'number'},
                                  'prompt': prompt + question},
                        'answer': amount})

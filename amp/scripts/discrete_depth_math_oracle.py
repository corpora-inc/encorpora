"""Dispatch only from visible problem IDs. Each solver reads the displayed givens."""
from fractions import Fraction

import discrete_decisions_oracle as decisions
import discrete_logic_oracle as logic
import discrete_models_oracle as models
import discrete_networks_oracle as networks
import discrete_procedures_oracle as procedures
import discrete_sets_oracle as sets

MODULES = (decisions, logic, models, networks, sets, procedures)
SOLVERS = {key: module.solve for module in MODULES for key in module.SUPPORTED}
SUPPORTED = frozenset(SOLVERS)


def solve(public):
    if public['response']['kind'] != 'number':
        raise ValueError(public['templateId'])
    return SOLVERS[public['templateId']](public)


def review_problem(problem):
    if solve(problem['public']) != Fraction(problem['answer']):
        raise ValueError(problem['public']['prompt'])


def self_test():
    assert len(SOLVERS) == sum(len(m.SUPPORTED) for m in MODULES)
    networks.self_test()

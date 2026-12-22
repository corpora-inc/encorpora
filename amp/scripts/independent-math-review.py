#!/usr/bin/env python3
"""Independent prompt-based exact oracle. Read export-math-cases.ts JSONL on stdin."""
from variation_axes_oracle import self_test as review_variation_axes_fixtures
from quadrilateral_hierarchy_multiselect_oracle import SUPPORTED as HIERARCHY_MULTISELECT, solve as solve_hierarchy_multiselect, review_problem as review_hierarchy_multiselect_problem, self_test as review_hierarchy_multiselect_fixtures
from rational_equation_math_oracle import RATIONAL_EQUATION, RATIONAL_EQUATION_CHOICE, solve_rational_equation, review_rational_equation_fixtures, review_rational_equation_problem
from geometry_proof_math_oracle import GEOMETRY_PROOF, solve_geometry_proof, review_geometry_proof_fixtures, review_geometry_proof_problem
from radical_equation_math_oracle import RADICAL_EQUATION, RADICAL_EQUATION_CHOICE, solve_radical_equation, review_radical_equation_fixtures, review_radical_equation_problem
import decimal
import clause_coverage_oracle
import circle_gap_math_oracle
import congruence_arc_math_oracle
import parts_gap_math_oracle
import test_gap_oracle
import clock_skill_oracle
import fraction_clause_math_oracle
import importlib
import json
import math
import os
import re
import subprocess
import sys
from pathlib import Path
import clause_variants_oracle
from clause_variants_oracle import self_test as review_clause_fixtures
from collections import Counter
from fractions import Fraction
import clause_place_value_math_oracle as clause_place_value
import clause_transformation_math_oracle as clause_transformation


def slot_key(public, labels):
    """Canonical multi-part answer: blank id to the option whose label matches."""
    key = {}
    blanks = public['response']['blanks']
    require(len(blanks) == len(labels), 'Slot count')
    for blank, label in zip(blanks, labels):
        hits = [option['id'] for option in blank['options'] if option['label'] == label]
        require(len(hits) == 1, f'Slot {blank["id"]} should show {label} once')
        key[blank['id']] = hits[0]
    return json.dumps(key, separators=(',', ':'))
from rational_expression_math_oracle import RATIONAL_EXPRESSION, solve_rational_expression, review_rational_expression_fixtures, review_rational_expression_problem
from nonlinear_system_math_oracle import NONLINEAR_SYSTEM, solve_nonlinear_system, review_nonlinear_system_fixtures, review_nonlinear_system_problem
from elementary_math_oracle import ELEMENTARY, solve_elementary
from equal_groups_math_oracle import EQUAL_GROUPS, solve_equal_groups
from fraction_math_oracle import FRACTION_PRACTICE, FRACTION_CHOICE, solve_fraction_practice, review_fraction_expression_fixtures
from choice_math_oracle import CHOICE, solve_choice
from measurement_math_oracle import SUPPORTED as MEASUREMENT, solve as solve_measurement, self_test as review_measurement_fixtures
from algebra_math_oracle import ALGEBRA, ALGEBRA_CHOICE, solve_algebra, review_algebra_fixtures
from quadratic_math_oracle import QUADRATIC, QUADRATIC_CHOICE, solve_quadratic, review_quadratic_fixtures
from absolute_value_math_oracle import ABSOLUTE_VALUE, solve_absolute_value, review_absolute_value_fixtures, review_absolute_value_content, review_absolute_value_content_mutations
from polynomial_math_oracle import POLYNOMIAL, solve_polynomial, review_polynomial_fixtures, PolynomialShortcutReview
from factoring_math_oracle import FACTORING, solve_factoring, review_factoring_fixtures, review_explanation as review_factoring_explanation, FactoringReview, review_factoring_content
from inequality_math_oracle import INEQUALITY, solve_inequality, review_inequality_fixtures, InequalityReview, review_inequality_content
from percent_change_math_oracle import PERCENT_CHANGE, solve_percent_change, review_percent_change_fixtures, check_explanation as review_percent_explanation, review_percent_change_content
from linear_system_math_oracle import LINEAR_SYSTEM, solve_linear_system, review_linear_system_fixtures, LinearSystemReview, review_linear_system_explanation, review_linear_system_content
from right_triangle_math_oracle import RIGHT_TRIANGLE, RIGHT_TRIANGLE_CHOICE, solve_right_triangle, review_right_triangle_fixtures, RightTriangleCorpusReview, review_converse_explanation
from integer_exponent_math_oracle import INTEGER_EXPONENT, solve_integer_exponent, review_integer_exponent_fixtures, review_integer_exponent_explanation, review_integer_exponent_content, IntegerExponentReview
from right_triangle_figure_oracle import review_right_triangle_figures
from exponential_math_oracle import EXPONENTIAL, EXPONENTIAL_CHOICE, solve_exponential, review_exponential_fixtures
from power_math_oracle import POWER, POWER_CHOICE, solve_power, review_power_fixtures, review_power_problem
from algebra_statistics_math_oracle import ALGEBRA_STATISTICS, ALGEBRA_STATISTICS_CHOICE, solve_algebra_statistics, review_algebra_statistics_fixtures, review_algebra_statistics_problem
from coordinate_circle_math_oracle import COORDINATE_CIRCLE, solve_coordinate_circle, review_coordinate_circle_fixtures, review_coordinate_circle_problem
from similarity_trig_math_oracle import SIMILARITY_TRIG, solve_similarity_trig, review_similarity_trig_fixtures, review_similarity_trig_problem
from probability_rules_math_oracle import PROBABILITY_RULES, solve_probability_rules, review_probability_rules_fixtures, review_probability_rules_problem
from polygon_math_oracle import POLYGONS, POLYGONS_CHOICE, solve_polygon, review_polygon_fixtures, review_polygon_problem
from angle_math_oracle import ANGLES, ANGLES_CHOICE, solve_angle, review_angle_fixtures, review_angle_problem
from shape_math_oracle import SHAPES, SHAPES_CHOICE, solve_shape, review_shape_fixtures, review_shape_problem
from volume_coordinate_math_oracle import VOLUME_COORDINATE, VOLUME_COORDINATE_CHOICE, solve_volume_coordinate, review_volume_coordinate_fixtures, review_volume_coordinate_problem
from circle_measurement_math_oracle import CIRCLE, solve_circle, review_circle_fixtures, review_circle_content
from descriptive_statistics_math_oracle import DESCRIPTIVE_STATISTICS, solve_descriptive_statistics, review_descriptive_statistics_fixtures, review_explanation as review_statistics_explanation, review_descriptive_statistics_content, review_content_mutations as review_statistics_content_mutations
from completing_square_math_oracle import IDS as COMPLETING_SQUARE, solve_complete_square, self_test as review_completing_square_fixtures
from completing_square_content_oracle import CompletingSquareReview, self_test as review_completing_square_content_fixtures, review_completing_square_content
from print_math_oracle import review_print_math
from print_pdf_oracle import review_print_pdfs
from radical_public_oracle import RADICAL_TYPES, solve_radical, review_fixtures as review_radical_fixtures
from radical_math_oracle import review_arithmetic_fixtures as review_radical_arithmetic
from radical_content_oracle import check_problem as review_radical_problem, review_radical_content
from transformation_math_oracle import TRANSFORMATION, TRANSFORMATION_CHOICE, solve_transformation, review_transformation_fixtures, review_problem as review_transformation_problem, review_transformation_content, review_content_mutations as review_transformation_mutations
from angle_triangle_math_oracle import ANGLE_TRIANGLE, CHOICE_TYPES as ANGLE_TRIANGLE_CHOICE, solve_angle_triangle, review_angle_triangle_fixtures
from real_number_math_oracle import REAL_NUMBER, REAL_NUMBER_CHOICE, solve_real_number, review_real_number_fixtures, review_problem as review_real_number_problem, review_real_number_content, review_content_mutations as review_real_number_mutations
from number_system_math_oracle import NUMBER_SYSTEM, NUMBER_SYSTEM_CHOICE, solve_number_system, review_number_system_fixtures, review_problem as review_number_system_problem, review_number_system_content, review_content_mutations as review_number_system_mutations
from ratio_rate_math_oracle import RATIO_RATE, CHOICE_TYPES as RATIO_RATE_CHOICE, solve_ratio_rate, review_ratio_rate_fixtures, review_problem as review_ratio_rate_problem, review_ratio_rate_content, review_content_mutations as review_ratio_rate_mutations
from two_variable_math_oracle import TWO_VARIABLE, TWO_VARIABLE_CHOICE, solve_two_variable, review_two_variable_fixtures, review_problem as review_two_variable_problem, review_two_variable_content, review_content_mutations as review_two_variable_mutations
from linear_function_math_oracle import LINEAR_FUNCTION, LINEAR_FUNCTION_CHOICE, solve_linear_function, review_linear_function_fixtures, review_problem as review_linear_function_problem, review_linear_function_content, review_content_mutations as review_linear_function_mutations
from function_toolkit_math_oracle import FUNCTION_TOOLKIT, FUNCTION_TOOLKIT_CHOICE, solve_function_toolkit, review_function_toolkit_fixtures, review_problem as review_function_toolkit_problem, review_function_toolkit_content, review_content_mutations as review_function_toolkit_mutations
from quadratic_structure_math_oracle import QUADRATIC_STRUCTURE, QUADRATIC_STRUCTURE_CHOICE, solve_quadratic_structure, review_quadratic_structure_fixtures, review_problem as review_quadratic_structure_problem, review_quadratic_structure_content, review_content_mutations as review_quadratic_structure_mutations
from pattern_function_math_oracle import PATTERN_FUNCTION, PATTERN_FUNCTION_CHOICE, solve_pattern_function, review_pattern_function_fixtures, review_problem as review_pattern_function_problem, review_pattern_function_content, review_content_mutations as review_pattern_function_mutations
from equation_math_oracle import EQUATIONS, EQUATIONS_CHOICE, solve_equations, review_equation_fixtures, review_problem as review_equation_problem, review_equation_content, review_content_mutations as review_equation_mutations
from combinatorics_math_oracle import COMBINATORICS, solve_combinatorics, review_combinatorics_fixtures, review_problem as review_combinatorics_problem, review_combinatorics_content, review_content_mutations as review_combinatorics_mutations
from area_volume_math_oracle import AREA_VOLUME, solve_area_volume, review_area_volume_fixtures, review_problem as review_area_volume_problem, review_area_volume_content, review_content_mutations as review_area_volume_mutations
from rational_math_oracle import RATIONAL_TYPES, solve_rational, review_fixtures as review_rational_fixtures, RationalCorpus
from number_sense_math_oracle import NUMBER_SENSE, solve_number_sense, review_number_sense_fixtures, NumberSenseCorpus
from multiply_divide_math_oracle import MULTIPLY_DIVIDE, solve_multiply_divide, review_multiply_divide_fixtures, MultiplyDivideCorpus
from add_subtract_math_oracle import ADD_SUBTRACT, solve_add_subtract, review_add_subtract_fixtures, AddSubtractCorpus
from facts_math_oracle import FACTS, solve_facts, review_facts_fixtures, FactsCorpus
from fact_arrays_math_oracle import FACT_ARRAYS, solve_fact_arrays, review_fact_arrays_fixtures, FactArraysCorpus
from early_operations_math_oracle import EARLY_OPERATIONS, solve_early_operations, review_early_operations_fixtures, EarlyOperationsCorpus
from part_whole_math_oracle import PART_WHOLE, solve_part_whole, review_part_whole_fixtures
from decimal_math_oracle import DECIMAL, solve_decimal, review_decimal_fixtures, DecimalCorpus
from time_money_math_oracle import TIME_MONEY, TIME_MONEY_CHOICE, solve_time_money, review_time_money_fixtures
from attribute_math_oracle import ATTRIBUTE, ATTRIBUTE_CHOICE, solve_attribute, review_attribute_fixtures
from comparison_math_oracle import COMPARISON, COMPARISON_CHOICE, solve_comparison, review_comparison_fixtures, ComparisonCorpus
from data_display_math_oracle import DATA_DISPLAY, DATA_DISPLAY_CHOICE, solve_data_display, review_data_display_fixtures
from rational_content_oracle import check_problem as review_rational_problem, review_rational_content
import clause_variants_math_oracle
import advanced_algebra_gap_math_oracle
import lettered_part_oracle
import standard_parts_oracle


def clause_oracle(public):
    if test_gap_oracle.handles(public):
        return test_gap_oracle
    if congruence_arc_math_oracle.handles(public):
        return congruence_arc_math_oracle
    if advanced_algebra_gap_math_oracle.handles(public):
        return advanced_algebra_gap_math_oracle
    if standard_parts_oracle.handles(public):
        return standard_parts_oracle
    if lettered_part_oracle.handles(public):
        return lettered_part_oracle
    if parts_gap_math_oracle.handles(public):
        return parts_gap_math_oracle
    if circle_gap_math_oracle.handles(public):
        return circle_gap_math_oracle
    if clause_variants_math_oracle.handles_public(public):
        return clause_variants_math_oracle
    if clause_variants_oracle.matches(public):
        return clause_variants_oracle
    return None


def is_clause_variant(public):
    return clause_oracle(public) is not None


def solve_clause_variant(public):
    return clause_oracle(public).solve(public)


def review_clause_variant(problem):
    return clause_oracle(problem['public']).review_problem(problem)

# Add an independently derived solver here before adding a generated family.
SUPPORTED = frozenset({
    'count-objects', 'add-within-20', 'subtract-within-20',
    'fraction-model', 'add-fractions', 'rectangle-area', 'linear-equation',
    'mean-data', 'right-triangle', 'quadratic-vertex', 'geometric-sequence',
    'logarithm-integer', 'place-value-digit', 'decimal-addition',
    'compare-fractions', 'multiply-fractions', 'divide-fractions', 'ratio-missing',
    'percent-of', 'integer-addition', 'line-slope',
    'linear-system-x', 'simple-probability', 'arithmetic-term',
    'function-evaluation', 'unit-price', 'decimal-multiplication', 'operation-order',
    'coordinate-point-reading', 'graphed-line-slope', 'bar-chart-total',
    'bar-chart-difference', 'clock-elapsed-minutes', 'number-line-distance',
})
SUPPORTED = AREA_VOLUME | ANGLE_TRIANGLE | REAL_NUMBER | COMBINATORICS | DESCRIPTIVE_STATISTICS | SUPPORTED | CIRCLE | ELEMENTARY | FRACTION_PRACTICE | CHOICE | EQUAL_GROUPS | ALGEBRA | MEASUREMENT | QUADRATIC | POLYNOMIAL | INEQUALITY | RIGHT_TRIANGLE | PERCENT_CHANGE | LINEAR_SYSTEM | RADICAL_TYPES | RATIONAL_TYPES | INTEGER_EXPONENT | NUMBER_SYSTEM | RATIO_RATE | PATTERN_FUNCTION | DATA_DISPLAY | COMPARISON | PART_WHOLE | EQUATIONS | FACTS | VOLUME_COORDINATE | ADD_SUBTRACT | DECIMAL | TIME_MONEY | SHAPES | FACT_ARRAYS | MULTIPLY_DIVIDE | ATTRIBUTE | EARLY_OPERATIONS | POLYGONS | ANGLES | TRANSFORMATION | PROBABILITY_RULES | NUMBER_SENSE | SIMILARITY_TRIG | COORDINATE_CIRCLE | POWER | ALGEBRA_STATISTICS
SUPPORTED |= HIERARCHY_MULTISELECT
SUPPORTED |= RADICAL_EQUATION | RATIONAL_EQUATION | GEOMETRY_PROOF
SUPPORTED |= RATIONAL_EXPRESSION
SUPPORTED |= NONLINEAR_SYSTEM
SUPPORTED |= FACTORING
SUPPORTED |= COMPLETING_SQUARE
SUPPORTED |= LINEAR_FUNCTION
SUPPORTED |= QUADRATIC_STRUCTURE
SUPPORTED |= FUNCTION_TOOLKIT
SUPPORTED |= EXPONENTIAL
SUPPORTED |= TWO_VARIABLE
SUPPORTED |= {"two-column-triangle-proof"}


def require(condition, message):
    # Do not use assert: python -O must not disable review gates.
    if not condition:
        raise ValueError(message)


SUPPORTED |= ABSOLUTE_VALUE

PLAIN_MATH = re.compile(r'\$([^$]+)\$')


# Only a single typeset name is read as text: a variable ($x$, $A'$), a named
# point ($A(1, 2)$), a pair ($(x, y)$), an angle ($\\angle ABC$) or a fraction.
# A formula with an operation keeps its TeX, so checks of written arithmetic
# still see it.
PLAIN_NAME = re.compile(r"[A-Za-z]+'?|[A-Z]'?\([^()$=]*\)|\([a-z], [a-z]\)|\\angle\s*[A-Z]+'?|\\t?frac\{\d+\}\{\d+\}|[\dπ]+π?[a-z]?")


def plain_span(match):
    tex = match.group(1)
    if not PLAIN_NAME.fullmatch(tex):
        return match.group(0)
    reading = re.sub(r'\\angle\s*', '∠', tex)
    reading = re.sub(r'\\t?frac\{([^{}]*)\}\{([^{}]*)\}', r'\1/\2', reading)
    return reading.replace("'", '′')


def plain_reading(value):
    """Read typeset names as text without changing formulas or sentence marks."""
    if isinstance(value, str):
        return PLAIN_MATH.sub(plain_span, value)
    if isinstance(value, list):
        return [plain_reading(item) for item in value]
    if isinstance(value, dict):
        return {key: plain_reading(item) for key, item in value.items()}
    return value


def sentence_reading(value, sentence=False):
    """Give display math a terminal sentence mark for legacy prose parsers.

    Only sentence fields qualify. Answers, options, identifiers, operands and
    operators are unchanged. This reading is tried only after the original.
    """
    if isinstance(value, str):
        if (sentence and value and not re.search(r'[.!?;]\s*$', value)
                and re.search(r'(?:\$|[\d)\]□a-zA-Z²³])\s*$', value)):
            mark = '?' if re.match(r'(?:Which|What|How)\b', value) else '.'
            return value.rstrip() + mark
        return value
    if isinstance(value, list):
        return [sentence_reading(item, sentence) for item in value]
    if isinstance(value, dict):
        return {key: sentence_reading(item, key in {'prompt', 'hint', 'explanation'})
                for key, item in value.items()}
    return value


def equivalent_readings(value):
    yield value
    punctuated = sentence_reading(value)
    seen = [value]
    for reading in (punctuated, plain_reading(value), plain_reading(punctuated)):
        if reading not in seen:
            seen.append(reading)
            yield reading


READING_ERRORS = (ValueError, TypeError, KeyError, AttributeError, StopIteration, IndexError)


def read_plainly(check):
    """Try original wording, display punctuation and typeset-name readings.

    Keep the original error if none passes; never repair mathematical content.
    """
    def check_typeset(*args, **kwargs):
        first_error = None
        for reading in equivalent_readings(list(args)):
            try:
                result = check(*reading, **kwargs)
                if result is not False:
                    return result
            except READING_ERRORS as error:
                if first_error is None:
                    first_error = error
        if first_error is not None:
            raise first_error
        return False
    check_typeset.__wrapped__ = check
    return check_typeset


class FamilyOracle:
    """A scripts/<family>_math_oracle.py module exposing SUPPORTED, solve,
    review_problem and self_test. Discovered by file name, so adding a family
    oracle never edits this script. Optional module attributes:

    REVIEW_RETURNS_ANSWER = True  review_problem(problem) returns the expected
                                  answer, compared with problem['answer'].
                                  Otherwise review_problem is a check and
                                  solve() supplies the expected answer.
    CHOICE_REVIEW = <ids>         templates whose solve() returns an option id
                                  (or other exact string) compared without
                                  Fraction; 'choice-response' means every
                                  template whose response kind is 'choice'.
    """

    API = ('SUPPORTED', 'solve', 'review_problem', 'self_test')

    def __init__(self, module):
        self.name = module.__name__
        self.supported = frozenset(module.SUPPORTED)
        # The module's own functions, held before read_plainly wraps the
        # module attributes below, exactly as an imported name would be.
        self.solve = module.solve
        self.review_problem = module.review_problem
        self.self_test = module.self_test
        self.returns_answer = getattr(module, 'REVIEW_RETURNS_ANSWER', False) is True
        choice = getattr(module, 'CHOICE_REVIEW', frozenset())
        self.choice_by_response = choice == 'choice-response'
        self.choice = frozenset() if self.choice_by_response else frozenset(choice)
        require(self.choice <= self.supported, f'{self.name}: CHOICE_REVIEW names templates outside SUPPORTED')

    def reviews_choice(self, template, choice_response):
        return template in self.choice or (self.choice_by_response and choice_response)


def discover_family_oracles(directory=Path(__file__).resolve().parent):
    oracles = []
    for path in sorted(directory.glob('*_math_oracle.py')):
        module = importlib.import_module(path.stem)
        if all(hasattr(module, name) for name in FamilyOracle.API):
            oracles.append(FamilyOracle(module))
    return tuple(oracles)


FAMILY_ORACLES = discover_family_oracles()
FAMILY_ORACLE_FOR = {}
for _oracle in FAMILY_ORACLES:
    for _template in _oracle.supported:
        # Dispatch order is irrelevant only while every template has one oracle.
        require(_template not in SUPPORTED and _template not in FAMILY_ORACLE_FOR,
                f'{_oracle.name}: template {_template} already has an independent oracle')
        FAMILY_ORACLE_FOR[_template] = _oracle
SUPPORTED |= frozenset(FAMILY_ORACLE_FOR)


def family_oracle(name):
    """The discovered oracle for a module name, e.g. 'sat_completion_math_oracle'."""
    return next(oracle for oracle in FAMILY_ORACLES if oracle.name == name)


def reviews_family_choice(template, choice_response):
    oracle = FAMILY_ORACLE_FOR.get(template)
    return oracle is not None and oracle.reviews_choice(template, choice_response)


# Family oracles also call their own solvers and checks (worksheet, lesson and
# explanation reviews); each reads typeset variables the same way.
PLAIN_CHECKS = re.compile(r'^(?:solve|review_|check_|parse|worked_answer|equation_of)')
for _module in list(sys.modules.values()):
    if getattr(_module, '__name__', '').endswith('_math_oracle'):
        for _name, _value in list(vars(_module).items()):
            if PLAIN_CHECKS.match(_name) and callable(_value) and getattr(_value, '__module__', None) == _module.__name__:
                setattr(_module, _name, read_plainly(_value))


def rename_steps_key(public):
    """The three numerators after renaming over the stated common denominator."""
    response = public['response']
    text = ''.join(part['text'] if 'text' in part else '' for part in response['sentence'])
    fracs = [(int(top), int(bottom)) for top, bottom in re.findall(r'\\frac\{(\d+)\}\{(\d+)\}', text)]
    require(len(fracs) == 2, 'Two fractions to rename')
    denominator = int(re.search(r'denominator (\d+)', public['prompt']).group(1))
    mixed = re.match(r'(\d+) ', text)
    whole = int(mixed.group(1)) if mixed else 0
    (top_a, den_a), (top_c, den_c) = fracs
    require(den_a and den_c and denominator % den_a == 0 and denominator % den_c == 0, 'Common denominator')
    renamed_a = (whole * den_a + top_a) * (denominator // den_a)
    renamed_c = top_c * (denominator // den_c)
    difference = '−' in text
    require(not difference or renamed_a > renamed_c, 'Positive difference')
    total = renamed_a - renamed_c if difference else renamed_a + renamed_c

    def option_id(blank_id, value):
        blank = next(item for item in response['blanks'] if item['id'] == blank_id)
        hits = [option['id'] for option in blank['options'] if option['label'] == str(value)]
        require(len(hits) == 1, f'{blank_id} needs {value}')
        return hits[0]

    return json.dumps({
        'left': option_id('left', renamed_a),
        'right': option_id('right', renamed_c),
        'sum': option_id('sum', total),
    }, separators=(',', ':'))


def area_rectangle_choice(public):
    """Both sides are proper fractions. The keyed area is their product, in lowest terms."""
    found = re.findall(r'\\frac\{(\d+)\}\{(\d+)\}', public['prompt'])
    require(len(found) == 2, 'Two side fractions')
    (a, b), (c, d) = ((int(n), int(den)) for n, den in found)
    require(0 < a < b and 0 < c < d, 'Proper sides')
    key = Fraction(a * c, b * d)
    options = public['response']['options']
    require(len(options) == 4, 'Four areas')
    hits = []
    for option in options:
        body = option['label'].replace('$', '')
        match = re.fullmatch(r'\\frac\{(\d+)\}\{(\d+)\} square inch', body)
        require(match is not None, 'Area choice form')
        value = Fraction(int(match[1]), int(match[2]))
        require(value.numerator == int(match[1]) and value.denominator == int(match[2]), 'Lowest terms')
        if value == key:
            hits.append(option['id'])
    require(len(hits) == 1, 'One matching area')
    return hits[0]


def rectangle_width(public):
    """Width = area ÷ length for a rectangle named in the prompt."""
    found = re.fullmatch(
        r'A rectangle has area (\d+)/(\d+) square (mile|meter) and length (?:(\d+) )?(\d+)/(\d+) \3\. How wide is it\?',
        public['prompt'])
    require(found is not None, 'Rectangle prompt')
    area = Fraction(int(found[1]), int(found[2]))
    whole = int(found[4]) if found[4] else 0
    length = whole + Fraction(int(found[5]), int(found[6]))
    require(length > 0, 'Length')
    return area / length


def solve(public):
    """Solve public givens with equivalent prose/display readings only."""
    return read_plainly(solve_family)(public)


def solve_family(public):
    for clause in (clause_place_value, clause_transformation):
        if clause.handles(public):
            return clause.solve(public)
    if clause_coverage_oracle.recognizes(public):
        return clause_coverage_oracle.solve(public)
    clause_answer = fraction_clause_math_oracle.solve_clause(public)
    if clause_answer is not None:
        return clause_answer
    if is_clause_variant(public):
        return solve_clause_variant(public)
    oracle = FAMILY_ORACLE_FOR.get(public["templateId"])
    if oracle is not None:
        return oracle.solve(public)
    if public["templateId"] in HIERARCHY_MULTISELECT:
        return solve_hierarchy_multiselect(public)
    if public["templateId"] in RADICAL_EQUATION:
        return solve_radical_equation(public)
    if public["templateId"] in RATIONAL_EQUATION:
        return solve_rational_equation(public)
    if public["templateId"] in GEOMETRY_PROOF:
        return solve_geometry_proof(public)
    if public["templateId"] in RATIONAL_EXPRESSION:
        return solve_rational_expression(public)
    if public["templateId"] in NONLINEAR_SYSTEM:
        return solve_nonlinear_system(public)
    template = public['templateId']
    if template in AREA_VOLUME:
        return solve_area_volume(public)
    if template in TWO_VARIABLE:
        return solve_two_variable(public)
    if template in NUMBER_SENSE:
        return solve_number_sense(public)
    if template in TRANSFORMATION:
        return solve_transformation(public)
    if template in COMPLETING_SQUARE:
        return solve_complete_square(public)
    if template in LINEAR_FUNCTION:
        return solve_linear_function(public)
    if template in QUADRATIC_STRUCTURE:
        return solve_quadratic_structure(public)
    if template in FUNCTION_TOOLKIT:
        return solve_function_toolkit(public)
    if template in ANGLE_TRIANGLE:
        return solve_angle_triangle(public)
    if template in REAL_NUMBER:
        return solve_real_number(public)
    if template in NUMBER_SYSTEM:
        return solve_number_system(public)
    if template in MULTIPLY_DIVIDE:
        return solve_multiply_divide(public)
    if template in RATIO_RATE:
        return solve_ratio_rate(public)
    if template in SHAPES:
        return solve_shape(public)
    if template in ANGLES:
        return solve_angle(public)
    if template in POLYGONS:
        return solve_polygon(public)
    if template in EXPONENTIAL:
        return solve_exponential(public)
    if template in PROBABILITY_RULES:
        return solve_probability_rules(public)
    if template in SIMILARITY_TRIG:
        return solve_similarity_trig(public)
    if template in COORDINATE_CIRCLE:
        return solve_coordinate_circle(public)
    if template in ALGEBRA_STATISTICS:
        return solve_algebra_statistics(public)
    if template in POWER:
        return solve_power(public)
    if template in PATTERN_FUNCTION:
        return solve_pattern_function(public)
    if template in EQUATIONS:
        return solve_equations(public)
    if template in ADD_SUBTRACT:
        return solve_add_subtract(public)
    if template in VOLUME_COORDINATE:
        return solve_volume_coordinate(public)
    if template in FACTS:
        return solve_facts(public)
    if template in FACT_ARRAYS:
        return solve_fact_arrays(public)
    if template in EARLY_OPERATIONS:
        return solve_early_operations(public)
    if template in PART_WHOLE:
        return solve_part_whole(public)
    if template in DECIMAL:
        return solve_decimal(public)
    if template in TIME_MONEY:
        return solve_time_money(public)
    if template in ATTRIBUTE:
        return solve_attribute(public)
    if template in COMPARISON:
        return solve_comparison(public)
    if template in DATA_DISPLAY:
        return solve_data_display(public)
    if template in COMBINATORICS:
        return solve_combinatorics(public)
    if template in RADICAL_TYPES:
        return solve_radical(public)
    if template in RATIONAL_TYPES:
        return solve_rational(public)
    if template in CIRCLE:
        return solve_circle(public)
    if template in INTEGER_EXPONENT:
        return solve_integer_exponent(public)
    if template in DESCRIPTIVE_STATISTICS:
        return solve_descriptive_statistics(public)
    if template in PERCENT_CHANGE:
        return solve_percent_change(public)
    if template in LINEAR_SYSTEM:
        return solve_linear_system(public)
    if template in INEQUALITY:
        return solve_inequality(public)
    if template in RIGHT_TRIANGLE:
        return solve_right_triangle(public)
    if template in POLYNOMIAL:
        return solve_polynomial(public)
    if template in FACTORING:
        return solve_factoring(public)
    if template in QUADRATIC:
        return solve_quadratic(public)
    if template in ABSOLUTE_VALUE:
        return solve_absolute_value(public)
    if template in MEASUREMENT:
        return solve_measurement(public)
    if template in ALGEBRA:
        return solve_algebra(public)
    if template in CHOICE:
        return solve_choice(public)
    if template in EQUAL_GROUPS:
        return solve_equal_groups(public)
    if template in FRACTION_PRACTICE:
        return solve_fraction_practice(public)
    if template in ELEMENTARY:
        return solve_elementary(public)
    prompt = public['prompt']
    # Standard notation omits a coefficient of 1 ("x + 5y", "−x²"); restore it
    # for terms inside equations and expressions before reading the givens.
    prompt = re.sub(r'([:;=+−-]\s*)([xy])(?=²|\s*[+=−-]|\s*$)', r'\g<1>1\2', prompt)
    numbers = [int(value) for value in re.findall(r'-?[0-9]+', prompt)]
    figure = public.get('figure')
    f = Fraction
    if template in {'coordinate-point-reading', 'graphed-line-slope'}:
        require(figure['kind'] == 'coordinate-plane', 'Wrong coordinate representation')
        require(figure['xMin'] < figure['xMax'] and figure['yMin'] < figure['yMax'], 'Invalid coordinate bounds')
        points = figure['points']
        require(all(figure['xMin'] <= point['x'] <= figure['xMax'] and
                    figure['yMin'] <= point['y'] <= figure['yMax'] and
                    all(type(point[axis]) is int or template == 'coordinate-point-reading' and
                        (Fraction(point[axis]) * 2).denominator == 1 for axis in 'xy') for point in points),
                'Coordinates must be visible grid points, or halfway between gridlines when read')
        if template == 'coordinate-point-reading':
            require(len(points) == 1 and points[0]['label'] == 'P', 'Expected one point P')
            requested = re.search(r'What is the ([xy])-coordinate of point P', prompt)
            require(requested is not None, 'Ambiguous requested coordinate')
            return Fraction(points[0][requested[1]])
        require(len(points) == 2 and [point['label'] for point in points] == ['A', 'B'], 'Expected points A and B')
        left, right = points
        slope = f(right['y']-left['y'], right['x']-left['x'])
        lines = figure['lines']
        require(len(lines) == 1, 'Expected a single line')
        line = lines[0]
        # Rendering uses floating coefficients; grading remains an exact rational.
        require(math.isfinite(line['m']) and math.isfinite(line['b']) and
                math.isclose(line['m'], float(slope), rel_tol=0, abs_tol=1e-12), 'Line slope contradicts points')
        require(all(math.isclose(line['m']*point['x']+line['b'], point['y'], rel_tol=0, abs_tol=1e-12)
                    for point in points), 'Drawn line does not pass through marked points')
        return slope
    if template in {'bar-chart-total', 'bar-chart-difference'}:
        require(figure['kind'] == 'bar-chart', 'Wrong chart representation')
        categories, values = figure['categories'], figure['values']
        if template == 'bar-chart-total' and 'not drawn yet' in prompt:
            total = int(re.search(r'of (\d+) students', prompt).group(1))
            require(figure['valueLabel'] == 'Pets' and 2 <= len(values) <= 3, 'A missing bar leaves the drawn pets')
            require(all(type(value) is int and value > 0 for value in values), 'Drawn bars are positive')
            require(sum(values) < total <= 20, 'The missing bar is part of a total at most 20')
            return total - sum(values)
        if template == 'bar-chart-difference':
            require(3 <= len(categories) == len(values) <= 4 and len(set(categories)) == len(categories) and
                    all(type(value) is int and value > 0 for value in values), 'Three or four counted categories')
            asked = re.search(r'How many (more|fewer) ', prompt)
            named = sorted((m.start(), i) for i, name in enumerate(categories)
                           for m in re.finditer(r'\b' + re.escape(name) + r'(?:s?day|nesday)?\b', prompt))
            require(asked is not None and len(named) == 2 and named[0][0] > asked.start(), 'Two named categories')
            difference = values[named[0][1]] - values[named[1][1]]
            if asked[1] == 'fewer':
                difference = -difference
            require(difference > 0, 'The comparison names the wrong larger category')
            return difference
        require(figure['valueLabel'] == 'Trees', 'Wrong chart representation')
        require(len(categories) == len(values) == 3 and len(set(categories)) == 3 and
                all(type(value) is int and value >= 0 for value in values), 'Invalid category counts')
        return sum(values)
    if template == 'clock-elapsed-minutes':
        if 'whole trip' in prompt or 'that in all?' in prompt:
            parts = [int(n) for n in re.findall(r'(\d+) minutes', prompt)]
            require(len(parts) >= 2, 'A trip needs its parts')
            require('whole trip' not in prompt or 'walks home' in prompt, 'A whole trip comes home')
            return sum(parts)
        if 'minutes' in prompt and 'clock' not in prompt and ':' not in prompt:
            counts = [int(n) for n in re.findall(r'(\d+)', prompt)]
            require(len(counts) == 2 and counts[0] != counts[1], 'A difference of two times')
            return abs(counts[0] - counts[1])
        if prompt.startswith('Reading club starts'):
            start_h, start_m, end_h, end_m = map(int, re.search(
                r'(\d{1,2}):(\d{2}).*ends at (\d{1,2}):(\d{2})', prompt).groups())
            require(figure['kind'] == 'clock' and figure['hour'] == start_h and figure['minute'] == start_m, 'Clock matches the start')
            return (end_h * 60 + end_m) - (start_h * 60 + start_m)
        require(figure['kind'] == 'clock' and 1 <= figure['hour'] <= 12 and
                0 <= figure['minute'] < 60, 'Invalid clock')
        end_time = re.search(r'ends at ([0-9]+):([0-9]{2}) later that same morning', prompt)
        require(end_time is not None, 'Missing same-morning ending time')
        hour, minute = map(int, end_time.groups())
        require(1 <= hour < 12 and 0 <= minute < 60, 'Ending time outside morning')
        elapsed = hour*60 + minute - (figure['hour']*60 + figure['minute'])
        require(0 < elapsed <= 120, 'Duration outside supported bounds')
        return elapsed
    if template == 'number-line-distance':
        require(figure['kind'] == 'number-line' and figure['min'] < figure['max'], 'Invalid number line')
        left, right = figure['points']
        require(all(type(point) is int and figure['min'] <= point <= figure['max'] for point in (left, right)),
                'Marked points must be visible integer ticks')
        require(left != right, 'Distance question needs distinct points')
        return abs(right-left)
    if template == 'count-objects':
        def drawn_count(scene_figure):
            require(scene_figure['kind'] == 'scene', 'Scene required')
            total = 0
            found = False
            for element in scene_figure['scene']['elements']:
                if element['type'] == 'array':
                    total += element['rows'] * element['columns']
                    found = True
                elif element['type'] == 'tenFrame':
                    total += sum(group['count'] for group in element['groups'])
                    found = True
            require(found and 1 <= total <= 20, 'No counted objects')
            return total
        if figure['kind'] == 'collection':
            require(prompt == 'How many dots are shown?' and 1 <= figure['count'] <= 10, 'Invalid counting representation')
            return figure['count']
        require(figure['kind'] == 'scene', 'Count objects are a collection or a scene')
        settled = re.search(r'There (?:is|are) (\d+)', prompt)
        if 'One more' in prompt:
            require(settled is not None, 'The settled count is missing')
            n = int(settled.group(1))
            require(1 <= n <= 19 and drawn_count(figure) == n + 1, 'One more is not drawn')
            return n + 1
        if '. Count back one. ' in prompt:
            require(settled is not None, 'The settled count is missing')
            n = int(settled.group(1))
            require(2 <= n <= 20 and drawn_count(figure) == n, 'The group counted back from is not drawn')
            return n - 1
        if prompt.startswith('Ana counted'):
            labels = re.search(r'Her labels are ([0-9, ]+)\.', prompt)
            require(labels is not None, 'Ana\'s labels are missing')
            count = len([part for part in labels.group(1).split(',') if part.strip()])
            require(drawn_count(figure) == count and 6 <= count <= 10, 'The row and the labels disagree')
            return count
        require(prompt.startswith('How many ') and prompt.endswith(' are shown?') and 'dots' not in prompt,
                'Unexpected count prompt')
        return drawn_count(figure)
    if template == 'add-within-20' and public['response']['kind'] != 'number':
        found = re.search(r'double (\d+) \+ \1, and what is (\d+) \+ (\d+)\?', prompt)
        require(found is not None, 'Near-double wording')
        double = 2 * int(found[1])
        total = int(found[2]) + int(found[3])
        return slot_key(public, [str(double), str(total)])
    if template == 'add-within-20':
        require(len(numbers) == 2 and min(numbers) >= 0 and sum(numbers) <= 20, 'Addition bounds')
        # The scene: a 0–20 number line marked at the greater addend, with
        # jumps from it that total the other addend; the sum stays unknown.
        require(figure['kind'] == 'scene', 'Number-line scene required')
        (line,) = figure['scene']['elements']
        require(line['type'] == 'numberLine' and line['min'] == 0 and line['max'] == 20, 'A 0 to 20 number line')
        require([m['at'] for m in line['marks']] == [max(numbers)], 'The greater addend is marked')
        position = max(numbers)
        for hop in line.get('hops', []):
            require(hop['from'] == position, 'Jumps continue from the last landing')
            position += hop['by']
        require(position == sum(numbers), 'Jumps total the other addend')
        hops = line.get('hops', [])
        require(not hops or hops[-1].get('landing', 'derived') != 'shown', 'The sum stays unknown')
        return sum(numbers)
    if template == 'subtract-within-20':
        a, b = numbers
        require(0 <= b <= a <= 20, 'Subtraction bounds')
        return a - b
    if template == 'fraction-model':
        require(figure['kind'] == 'fraction' and 0 < figure['selected'] < figure['parts'], 'Invalid fraction representation')
        return f(figure['selected'], figure['parts'])
    if template in {'add-fractions', 'compare-fractions', 'multiply-fractions', 'divide-fractions'}:
        if template == 'add-fractions' and public['response']['kind'] == 'multi-part-choice':
            return rename_steps_key(public)
        if template == 'divide-fractions' and public['prompt'].startswith('A rectangle has area'):
            return rectangle_width(public)
        if template == 'multiply-fractions' and public['response']['kind'] == 'choice':
            return area_rectangle_choice(public)
        a, b, c, d = numbers
        left, right = f(a, b), f(c, d)
        if template == 'add-fractions':
            return left + right
        if template == 'compare-fractions':
            require(left != right, 'Comparison must have a unique larger fraction')
            return max(left, right)
        if template == 'multiply-fractions':
            return left * right
        return left / right
    if template == 'rectangle-area':
        width, height = numbers
        require(figure == {'kind': 'rectangle', 'width': width, 'height': height, 'unit': 'cm'}, 'Rectangle prompt/figure mismatch')
        return width * height
    if template == 'linear-equation':
        coefficient, constant, total = numbers
        return f(total - constant, coefficient)
    if template == 'mean-data':
        require(figure == {'kind': 'dataset', 'values': numbers} and len(numbers) == 5, 'Dataset mismatch')
        return f(sum(numbers), len(numbers))
    if template == 'right-triangle':
        rounded = re.search(r'to the nearest (whole number|tenth)\?$', public['prompt'])
        a, b = numbers
        require(figure == {'kind': 'right-triangle', 'a': a, 'b': b, 'unit': 'cm'}, 'Triangle prompt/figure mismatch')
        square = a*a + b*b
        root = math.isqrt(square)
        if rounded:
            # Rounded form: the hypotenuse must be irrational, then round half up
            # with 60-digit decimal arithmetic rather than the author's midpoint test.
            require(root*root != square, 'A rounded hypotenuse needs an irrational root')
            places = {'whole number': 0, 'tenth': 1}[rounded[1]]
            with decimal.localcontext() as context:
                context.prec = 60
                value = decimal.Decimal(square).sqrt().quantize(decimal.Decimal(1).scaleb(-places), rounding=decimal.ROUND_HALF_UP)
            return f(value)
        require(root*root == square, 'Integer-root family produced an irrational result')
        return root
    if template == 'quadratic-vertex' and public.get('templateVersion', 1) >= 2:
        stated = re.search(r'(what is the|at which value of x does|at which value of \$x\$ does) .*?\$?f\(x\) = ([^$?]+?)\$?(?: reach its (minimum|maximum))?\?$', public['prompt'])
        require(stated is not None and 'For real' in public['prompt'], 'Unreadable quadratic question')
        rule = re.sub(r'\s', '', stated[2])
        word = stated[3] or re.search(r'the (minimum|maximum) value', public['prompt'])[1]
        amount = lambda text: Fraction({'': '1', '+': '1', '-': '-1'}.get(text or '', text or '1'))
        vertex_form = re.fullmatch(r'([+-]?\d*)\(x([+-]\d+)\)\^2([+-]\d+)?', rule)
        standard = re.fullmatch(r'([+-]?\d*)x\^2(?:([+-]\d*)x)?([+-]\d+)?', rule)
        require((vertex_form is None) != (standard is None), 'Vertex form or standard form expected: ' + rule)
        if vertex_form:
            a, shift, k = amount(vertex_form[1]), Fraction(vertex_form[2]), Fraction(vertex_form[3] or 0)
            b, c = 2 * a * shift, a * shift ** 2 + k
        else:
            a, b, c = amount(standard[1]), amount(standard[2]) if standard[2] is not None else Fraction(0), Fraction(standard[3] or 0)
        # A quadratic with a > 0 has a least value c - b²/(4a) at -b/(2a), and with a < 0 a greatest one.
        require(word == ('minimum' if a > 0 else 'maximum'), 'The parabola has no such extreme')
        return -b / (2 * a) if stated[1].startswith('at') else c - b * b / (4 * a)
    if template == 'quadratic-vertex':
        coefficient, vertex_x, vertex_y = numbers
        require(coefficient > 0 and 'For real x' in prompt, 'Minimum requires positive coefficient and real domain')
        return vertex_y
    if template == 'geometric-sequence':
        # Shrinking sequences are read from their own wording, as exact quotients.
        divided = re.fullmatch(r'A pattern starts at ([0-9]+)\. Each term is the previous term divided by ([0-9]+)\. What is term ([0-9]+) \(the first term is term 1\)\?', public['prompt'])
        ratio_form = re.fullmatch(r'A geometric sequence has first term ([0-9]+) and common ratio \$\\frac\{1\}\{([0-9]+)\}\$\. What is term ([0-9]+) \(the first term is term 1\)\?', public['prompt'])
        shrinking = divided or ratio_form
        if shrinking:
            first, divisor, term = (int(value) for value in shrinking.groups())
            require(divisor >= 2 and term >= 3, 'A shrinking sequence needs a divisor of at least 2')
            result = f(first)
            for _ in range(term - 1):
                result /= divisor
                require(result.denominator == 1, 'Every term of a shrinking sequence is a whole number')
            return result
        first, ratio, term, first_label = numbers
        require(first_label == 1, 'Unsupported sequence indexing')
        result = first
        for _ in range(term - 1):
            result *= ratio
        return result
    if template == 'logarithm-integer':
        base, argument = numbers
        require(base > 1 and argument > 0, 'Invalid logarithm domain')
        value, exponent = 1, 0
        while value < argument:
            value *= base
            exponent += 1
        require(value == argument, 'Integer logarithm family produced a noninteger result')
        return exponent
    if template == 'place-value-digit':
        number, = numbers
        positions = [place for place in ('ones', 'tens', 'hundreds') if place in prompt]
        require(len(positions) == 1, 'Ambiguous digit position')
        place = ('ones', 'tens', 'hundreds').index(positions[0])
        return number // 10**place % 10 * 10**place
    if template in {'decimal-addition', 'decimal-multiplication'}:
        left, right = [f(value) for value in re.findall(r'[0-9]+\.[0-9]+', prompt)]
        return left + right if template == 'decimal-addition' else left * right
    if template == 'ratio-missing':
        blue, white, target_white = numbers
        return f(blue * target_white, white)
    if template == 'percent-of':
        percent, whole = numbers
        return f(percent * whole, 100)
    if template == 'integer-addition':
        left, right = numbers
        return left + right
    if template == 'line-slope':
        x1, y1, x2, y2 = numbers
        return f(y2-y1, x2-x1)
    if template == 'linear-system-x':
        a, b, e, c, d, total = numbers
        # Cramer's rule, distinct from generated elimination explanations.
        return f(e*d-b*total, a*d-b*c)
    if template == 'simple-probability':
        if 'equal sections labeled' in prompt:
            labels = [part.strip() for part in re.search(r'labeled ([A-D, ]+)\.', prompt)[1].split(',')]
            asked = re.search(r'landing on ([A-D])\?', prompt)[1]
            require(labels and len(labels) == numbers[0] and asked in labels, 'Spinner sections')
            return f(labels.count(asked), len(labels))
        if prompt.startswith('A class has'):
            size, girls = numbers[:2]
            require(18 <= size <= 32 and 7 <= girls <= size - 7, 'Class size')
            if 'Jane is chosen' in prompt:
                return f(1, size)
            if 'not a girl' in prompt:
                return f(size - girls, size)
            require('is a girl' in prompt, 'Class event')
            return f(girls, size)
        red, blue = numbers
        return f(red, red+blue)
    if template == 'arithmetic-term':
        first, difference, term, first_label = numbers
        require(first_label == 1, 'Unsupported sequence indexing')
        result = first
        for _ in range(term - 1):
            result += difference
        return result
    if template == 'function-evaluation':
        if not public['prompt'].startswith('If f(x) ='):
            return solve_function_rule(public['prompt'])
        a, b, c, x = numbers
        return a*x*x + b*x + c
    if template == 'unit-price':
        quantity, cost, target = numbers
        return f(cost*target, quantity)
    if template == 'operation-order':
        a, b, c, d = numbers
        return a + (b+c)*d
    raise ValueError(f'No independent solver for {template}')


def solve_function_rule(prompt):
    """Evaluate a displayed nonlinear rule at its displayed input."""
    import ast

    from function_toolkit_math_oracle import python_source, run

    found = re.search(
        r'\$f\(x\)=(.+?)\$\. What is \$f(?:\\left)?\((.+?)(?:\\right)?\)\$\?$',
        prompt,
    )
    require(found is not None, 'Unrecognized function rule')
    rule, raw = found.group(1), found.group(2)

    def ev(tex, env):
        return run(ast.parse(python_source(tex), mode='eval').body, env)

    return ev(rule, {'x': ev(raw, {})})


def check_generated_case(problem, check):
    """Record once after validation; retain the original error if both readings fail."""
    public = problem['public']
    try:
        first_error = None
        for reading in equivalent_readings(problem):
            try:
                check(reading, record=False)
            except READING_ERRORS as error:
                if first_error is None:
                    first_error = error
                continue
            check(reading)
            return
        raise first_error
    except (*READING_ERRORS, ZeroDivisionError, OverflowError) as error:
        raise ValueError(f"{public['templateId']}/{public['seed']}: {error}") from error


def review(stream, publications=True):
    first_line = next(stream, None)
    require(first_line is not None, 'Missing manifest')
    manifest = json.loads(first_line)
    require(manifest.get('kind') == 'manifest' and manifest.get('format') == 1, 'Unsupported manifest')
    ids = manifest['templates']
    require(isinstance(ids, list) and all(isinstance(item, str) for item in ids), 'Invalid template inventory')
    require(len(ids) == len(set(ids)) and set(ids) == SUPPORTED,
            f'Oracle inventory mismatch; unknown={set(ids)-SUPPORTED}, missing={SUPPORTED-set(ids)}')
    start, count = manifest['seedStart'], manifest['seedCount']
    require(type(start) is int and type(count) is int and start >= 0 and count >= 256, 'Require at least 256 seeds per family')
    seen, counts = set(), Counter()
    area_volume_equalities = 0
    polynomial_shortcuts = PolynomialShortcutReview()
    factoring_review = FactoringReview()
    inequality_review = InequalityReview()
    system_review = LinearSystemReview()
    exponent_review = IntegerExponentReview()
    completing_square_review = CompletingSquareReview()
    right_triangles = RightTriangleCorpusReview()
    rational_corpus = RationalCorpus()
    clause_counts = Counter()
    comparison_corpus = ComparisonCorpus()
    number_sense_corpus = NumberSenseCorpus()
    multiply_divide_corpus = MultiplyDivideCorpus()
    decimal_corpus = DecimalCorpus()
    add_subtract_corpus = AddSubtractCorpus()
    facts_corpus = FactsCorpus()
    fact_arrays_corpus = FactArraysCorpus()
    early_operations_corpus = EarlyOperationsCorpus()
    def check_case(problem, record=True):
        """Every review of one generated case, on the given reading of it."""
        nonlocal area_volume_equalities
        public = problem['public']
        template, seed = public['templateId'], public['seed']
        # Every clock-skill case, whichever oracle solves it: the time fits the skill.
        clock_skill_oracle.review_problem(problem)
        for clause in (clause_place_value, clause_transformation):
            if clause.handles(public):
                clause.review_problem(problem)
                return
        if clause_coverage_oracle.recognizes(public):
            clause_coverage_oracle.review_problem(problem)
            return
        clause_answer = fraction_clause_math_oracle.solve_clause(public)
        if clause_answer is not None:
            require(problem['answer'] == clause_answer, f'Mismatch {template}/{seed}: {public["prompt"]!r}; got {problem["answer"]}, expected {clause_answer}')
            return
        if is_clause_variant(public):
            review_clause_variant(problem)
            if record:
                clause_counts[template] += 1
            return
        solved = solve_family(public)
        family = FAMILY_ORACLE_FOR.get(template)
        if family is not None and not family.returns_answer:
            family.review_problem(problem)
        if template in COMPLETING_SQUARE:
            if record:
                completing_square_review.record(problem)
        if template in INTEGER_EXPONENT:
            if record:
                exponent_review.record(public, solved)
            review_integer_exponent_explanation(public, problem["explanation"])
        if template in RIGHT_TRIANGLE:
            if record:
                right_triangles.record(public, solved)
        if template in RIGHT_TRIANGLE_CHOICE:
            review_converse_explanation(public, problem['explanation'])
        if template in POLYNOMIAL:
            if record:
                polynomial_shortcuts.record(public, solved)
        if template in FACTORING:
            if record:
                factoring_review.record(public, solved)
            review_factoring_explanation(problem)
        if template in PERCENT_CHANGE:
            review_percent_explanation(public, problem['explanation'])
        if template in INEQUALITY:
            if record:
                inequality_review.record(public, solved)
        if template in LINEAR_SYSTEM:
            if record:
                system_review.record(public, solved)
            review_linear_system_explanation(public, problem['explanation'], problem['choiceFeedback'])
        if template in DESCRIPTIVE_STATISTICS:
            review_statistics_explanation(problem)
        if template in TRANSFORMATION:
            review_transformation_problem(problem)
        if template in PATTERN_FUNCTION:
            review_pattern_function_problem(problem)
        if template in TWO_VARIABLE:
            review_two_variable_problem(problem)
        if template in LINEAR_FUNCTION:
            review_linear_function_problem(problem)
        if template in RADICAL_EQUATION:
            review_radical_equation_problem(problem)
        if template in RATIONAL_EQUATION:
            review_rational_equation_problem(problem)
        if template in GEOMETRY_PROOF:
            review_geometry_proof_problem(problem)
        if template in RATIONAL_EXPRESSION:
            review_rational_expression_problem(problem)
        if template in NONLINEAR_SYSTEM:
            review_nonlinear_system_problem(problem)
        if template in QUADRATIC_STRUCTURE:
            review_quadratic_structure_problem(problem)
        if template in FUNCTION_TOOLKIT:
            review_function_toolkit_problem(problem)
        if template in EQUATIONS:
            review_equation_problem(problem)
        if template in COMBINATORICS:
            review_combinatorics_problem(problem)
        if template in AREA_VOLUME:
            checked = review_area_volume_problem(problem)
            if record:
                area_volume_equalities += checked
        if template in REAL_NUMBER:
            review_real_number_problem(problem)
        if template in NUMBER_SYSTEM:
            review_number_system_problem(problem)
        if template in RATIO_RATE:
            review_ratio_rate_problem(problem)
        # Generated answer is used only as the value under test, never as an oracle input.
        if template in RADICAL_TYPES:
            review_radical_problem(problem)
        if template in ADD_SUBTRACT:
            if record:
                add_subtract_corpus.record(public, solved)
        if template in FACTS:
            if record:
                facts_corpus.record(public, solved)
        if template in FACT_ARRAYS:
            if record:
                fact_arrays_corpus.record(public, solved)
        if template in EARLY_OPERATIONS:
            if record:
                early_operations_corpus.record(public, solved)
        if template in COMPARISON:
            if record:
                comparison_corpus.record(public, solved)
        if template in NUMBER_SENSE:
            if record:
                number_sense_corpus.record(public, solved)
        if template in MULTIPLY_DIVIDE:
            if record:
                multiply_divide_corpus.record(public, solved)
        if template in DECIMAL:
            if record:
                decimal_corpus.record(public, solved)
        if template in RATIONAL_TYPES:
            review_rational_problem(problem)
            if record:
                rational_corpus.record(public, solved)
        if family is not None and family.returns_answer:
            expected = family.review_problem(problem)
            actual = problem["answer"]
        elif template in HIERARCHY_MULTISELECT:
            expected = review_hierarchy_multiselect_problem(problem)
            actual = problem["answer"]
        elif reviews_family_choice(template, public['response']['kind'] == 'choice') or template in FRACTION_CHOICE | RADICAL_EQUATION_CHOICE | RATIONAL_EQUATION_CHOICE | GEOMETRY_PROOF | RATIONAL_EXPRESSION | FUNCTION_TOOLKIT_CHOICE | QUADRATIC_STRUCTURE_CHOICE | EXPONENTIAL_CHOICE | TRANSFORMATION_CHOICE | (COMPLETING_SQUARE - {'complete-square-term'}) | ANGLE_TRIANGLE_CHOICE | ANGLES_CHOICE | REAL_NUMBER_CHOICE | ABSOLUTE_VALUE | FACTORING | NUMBER_SYSTEM_CHOICE | POLYGONS_CHOICE | SHAPES_CHOICE | EQUATIONS_CHOICE or template in TWO_VARIABLE_CHOICE | LINEAR_FUNCTION_CHOICE | RATIO_RATE_CHOICE | PATTERN_FUNCTION_CHOICE | VOLUME_COORDINATE_CHOICE | DATA_DISPLAY_CHOICE | CHOICE | ALGEBRA_CHOICE | QUADRATIC_CHOICE | POLYNOMIAL | INEQUALITY | RIGHT_TRIANGLE_CHOICE | LINEAR_SYSTEM | RADICAL_TYPES | COMPARISON_CHOICE | TIME_MONEY_CHOICE | ATTRIBUTE_CHOICE | POWER_CHOICE | ALGEBRA_STATISTICS_CHOICE or (template in MEASUREMENT | PART_WHOLE and public["response"]["kind"] == "choice"):
            expected = solved
            actual = problem['answer']
            require(isinstance(actual, str), 'Choice answer must be an option ID')
        elif public['response']['kind'] not in ('number', 'fraction'):
            expected = solved
            actual = problem['answer']
            require(isinstance(expected, str) and isinstance(actual, str), 'Non-numeric answer must be text')
        elif isinstance(solved, str):
            # A string solution is text when it is not a number. A fraction
            # string such as 27/2 still matches a decimal answer such as 13.5.
            try:
                expected = Fraction(solved)
                actual = Fraction(problem['answer'])
            except (ValueError, ZeroDivisionError):
                expected = solved
                actual = problem['answer']
        else:
            expected = Fraction(solved)
            actual = Fraction(problem['answer'])
        require(actual == expected, f'Mismatch {template}/{seed}: {public["prompt"]!r}; got {actual}, expected {expected}')
        if template in VOLUME_COORDINATE:
            review_volume_coordinate_problem(problem)
        if template in SHAPES:
            review_shape_problem(problem)
        if template in ANGLES:
            review_angle_problem(problem)
        if template in POLYGONS:
            review_polygon_problem(problem)
        if template in PROBABILITY_RULES:
            review_probability_rules_problem(problem, solved)
        if template in SIMILARITY_TRIG:
            review_similarity_trig_problem(problem, solved)
        if template in COORDINATE_CIRCLE:
            review_coordinate_circle_problem(problem, solved)
        if template in ALGEBRA_STATISTICS:
            review_algebra_statistics_problem(problem, solved)
        if template in POWER:
            review_power_problem(problem, solved)
    for line_number, line in enumerate(stream, 2):
        require(line.strip(), f'Empty record at line {line_number}')
        record = json.loads(line)
        require(record.get('kind') == 'case', f'Unexpected record at line {line_number}')
        problem = record['problem']
        public = problem['public']
        template, seed = public['templateId'], public['seed']
        require(template in SUPPORTED, f'Unknown family {template}')
        match = re.fullmatch(r'independent-(0|[1-9][0-9]*)', seed)
        require(match is not None, f'Invalid seed {seed}')
        index = int(match[1])
        require(start <= index < start + count, f'Seed outside declared range: {seed}')
        identity = (template, seed)
        require(identity not in seen, f'Duplicate case {identity}')
        seen.add(identity)
        check_generated_case(problem, check_case)
        counts[template] += 1
    require(all(counts[template] == count for template in SUPPORTED), f'Incomplete coverage: {dict(counts)}')
    # Reject invalid input before the expensive authored-content fixtures. Every
    # successful review still runs the full fixture and mutation inventory.
    for oracle in FAMILY_ORACLES:
        oracle.self_test()
    clause_coverage_oracle.self_test()
    clock_skill_oracle.self_test()
    review_clause_fixtures()
    review_fraction_expression_fixtures()
    review_hierarchy_multiselect_fixtures()
    review_variation_axes_fixtures()
    review_radical_equation_fixtures()
    review_rational_equation_fixtures()
    review_geometry_proof_fixtures()
    review_rational_expression_fixtures()
    review_nonlinear_system_fixtures()
    area_volume_fixtures = review_area_volume_fixtures()
    area_volume_mutants = review_area_volume_mutations()
    review_two_variable_fixtures()
    review_two_variable_mutations()
    review_transformation_fixtures()
    review_transformation_mutations()
    review_completing_square_fixtures()
    review_completing_square_content_fixtures()
    review_linear_function_fixtures()
    review_linear_function_mutations()
    review_quadratic_structure_fixtures()
    review_quadratic_structure_mutations()
    review_function_toolkit_fixtures()
    review_function_toolkit_mutations()
    review_angle_triangle_fixtures()
    review_real_number_fixtures()
    review_real_number_mutations()
    review_number_system_fixtures()
    review_number_system_mutations()
    review_multiply_divide_fixtures()
    review_ratio_rate_fixtures()
    review_ratio_rate_mutations()
    review_shape_fixtures()
    review_angle_fixtures()
    review_polygon_fixtures()
    review_exponential_fixtures()
    review_probability_rules_fixtures()
    review_similarity_trig_fixtures()
    review_coordinate_circle_fixtures()
    review_algebra_statistics_fixtures()
    review_power_fixtures()
    review_pattern_function_fixtures()
    review_pattern_function_mutations()
    review_equation_fixtures()
    review_equation_mutations()
    review_add_subtract_fixtures()
    review_volume_coordinate_fixtures()
    review_facts_fixtures()
    review_fact_arrays_fixtures()
    review_early_operations_fixtures()
    review_part_whole_fixtures()
    review_decimal_fixtures()
    review_time_money_fixtures()
    review_attribute_fixtures()
    review_comparison_fixtures()
    review_number_sense_fixtures()
    review_data_display_fixtures()
    review_combinatorics_fixtures()
    review_combinatorics_mutations()
    review_radical_arithmetic()
    review_radical_fixtures()
    review_rational_fixtures()
    review_circle_fixtures()
    review_integer_exponent_fixtures()
    review_descriptive_statistics_fixtures()
    review_statistics_content_mutations()
    review_algebra_fixtures()
    review_measurement_fixtures()
    review_quadratic_fixtures()
    review_absolute_value_fixtures()
    review_absolute_value_content_mutations()
    review_polynomial_fixtures()
    review_factoring_fixtures()
    review_inequality_fixtures()
    review_percent_change_fixtures()
    review_linear_system_fixtures()
    review_right_triangle_fixtures()
    print('Independent area/volume review: ' + json.dumps({**area_volume_fixtures, 'checkedEqualities': area_volume_equalities}), file=sys.stderr)
    print('Independent area/volume content: ' + json.dumps({**review_area_volume_content(), 'rejectedContentMutations': area_volume_mutants}), file=sys.stderr)
    print('Independent number-sense coverage: ' + json.dumps(number_sense_corpus.finish()), file=sys.stderr)
    print('Independent coordinate-geometry content: ' + json.dumps(review_transformation_content()), file=sys.stderr)
    print('Independent completing-square coverage: ' + json.dumps(completing_square_review.finish(count)), file=sys.stderr)
    print('Independent completing-square content: ' + json.dumps(review_completing_square_content()), file=sys.stderr)
    print('Independent real-number content: ' + json.dumps(review_real_number_content()), file=sys.stderr)
    print('Independent number-system content: ' + json.dumps(review_number_system_content()), file=sys.stderr)
    print('Independent multiply-divide coverage: ' + json.dumps(multiply_divide_corpus.finish()), file=sys.stderr)
    print('Independent ratio and rate content: ' + json.dumps(review_ratio_rate_content()), file=sys.stderr)
    print('Independent Algebra 1 two-variable content: ' + json.dumps(review_two_variable_content()), file=sys.stderr)
    print('Independent Algebra 1 function content: ' + json.dumps(review_linear_function_content()), file=sys.stderr)
    print('Independent quadratic-structure content: ' + json.dumps(review_quadratic_structure_content()), file=sys.stderr)
    print('Independent function-toolkit content: ' + json.dumps(review_function_toolkit_content()), file=sys.stderr)
    print('Independent pattern/function content: ' + json.dumps(review_pattern_function_content(solve=solve_family)), file=sys.stderr)
    print('Independent equation content: ' + json.dumps(review_equation_content()), file=sys.stderr)
    print('Independent add-subtract coverage: ' + json.dumps(add_subtract_corpus.finish()), file=sys.stderr)
    print('Independent facts coverage: ' + json.dumps(facts_corpus.finish()), file=sys.stderr)
    print('Independent fact-array coverage: ' + json.dumps(fact_arrays_corpus.finish()), file=sys.stderr)
    print('Independent early-operations coverage: ' + json.dumps(early_operations_corpus.finish()), file=sys.stderr)
    print('Independent comparison coverage: ' + json.dumps(comparison_corpus.finish()), file=sys.stderr)
    print('Independent decimal comparison coverage: ' + json.dumps(decimal_corpus.finish()), file=sys.stderr)
    print('Independent combinatorics content: ' + json.dumps(review_combinatorics_content()), file=sys.stderr)
    print('Independent circle review: ' + json.dumps(review_circle_content()), file=sys.stderr)
    print('Independent radical content: ' + json.dumps(review_radical_content()), file=sys.stderr)
    legacy_counts = {template: count - clause_counts[template] for template in SUPPORTED}
    print('Independent clause coverage: ' + json.dumps(dict(clause_counts)), file=sys.stderr)
    print('Independent rational coverage: ' + json.dumps(rational_corpus.finish(count, legacy_counts)), file=sys.stderr)
    print('Independent rational content: ' + json.dumps(review_rational_content(review_variant=review_clause_variant)), file=sys.stderr)
    print('Independent integer-exponent coverage: ' + json.dumps(exponent_review.finish(legacy_counts)), file=sys.stderr)
    print('Independent integer-exponent content: ' + json.dumps(review_integer_exponent_content()), file=sys.stderr)
    print('Independent statistics content: '+json.dumps(review_descriptive_statistics_content()),file=sys.stderr)
    print('Independent percent-change review: ' + json.dumps(review_percent_change_content()), file=sys.stderr)
    print('Independent inequality worksheet/registry review: ' + json.dumps(review_inequality_content()), file=sys.stderr)
    print('Independent inequality coverage: ' + json.dumps(inequality_review.finish(count)), file=sys.stderr)
    print('Independent linear-system coverage: ' + json.dumps(system_review.finish(count, legacy_counts)), file=sys.stderr)
    print('Independent linear-system worksheet/figure review: ' + json.dumps(review_linear_system_content()), file=sys.stderr)
    print('Independent right-triangle coverage: ' + json.dumps(right_triangles.finish(count, legacy_counts)), file=sys.stderr)
    print('Known polynomial choice shortcuts: ' + json.dumps(polynomial_shortcuts.finish(count)), file=sys.stderr)
    print('Independent factoring breadth and named choice shortcuts: ' + json.dumps(factoring_review.finish(count)), file=sys.stderr)
    print('Independent factoring content: ' + json.dumps(review_factoring_content()), file=sys.stderr)
    print('Independent absolute-value content: '+json.dumps(review_absolute_value_content()),file=sys.stderr)
    print('Independent right-triangle teaching geometry: ' + json.dumps(review_right_triangle_figures()), file=sys.stderr)
    print('Independent print notation review: ' + json.dumps(review_print_math()), file=sys.stderr)
    if publications:
        review_publications()
    return {'cases': sum(counts.values()), 'families': len(counts), 'seedsPerFamily': count,
            'seedStart': start, 'mismatches': 0}


def review_publications(required=False):
    """Reader typesetting and the print layout/PDF review of the exported
    publications. `npm run review:math` rebuilds artifacts/publications first,
    so the print review sees current output. Unit tests point
    AMP_PUBLICATIONS_DIR at an absent directory so their result never depends
    on whatever happens to be on disk; `--publications-only` (the deep checks'
    publications lane, beside a cases-only lane) requires the export."""
    amp_root = Path(__file__).resolve().parent.parent
    publications = Path(os.environ.get('AMP_PUBLICATIONS_DIR') or amp_root / 'artifacts/publications')
    if not publications.exists():
        require(not required, f'No publication export directory at {publications}; run npm run publications first')
        print(f'Reader typesetting and print layout/PDF review not run: no publication export directory at {publications}; npm run review:math builds it.', file=sys.stderr)
        return None
    reader = subprocess.run(
        ['node', '--import', 'tsx', 'scripts/verify-reader-typesetting.ts'],
        cwd=amp_root,
        env={**os.environ, 'READER_REVIEW_OUT': str(amp_root / 'artifacts/reader-typesetting-review')},
        capture_output=True, text=True, timeout=120)
    require(reader.returncode == 0, f'Reader typesetting review failed: {reader.stderr}')
    print('Independent reader typesetting review: ' + reader.stdout.strip(), file=sys.stderr)
    pdfs = review_print_pdfs(publications)
    print('Independent PDF bounds review: ' + json.dumps(pdfs), file=sys.stderr)
    return pdfs


if __name__ == '__main__':
    try:
        # The deep checks run the two halves in parallel lanes: the cases
        # (`--cases-only`) and the export's print review (`--publications-only`).
        if sys.argv[1:] == ['--publications-only']:
            print(json.dumps(review_publications(required=True)))
        else:
            require(sys.argv[1:] in ([], ['--cases-only']),
                    'Usage: independent-math-review.py [--cases-only | --publications-only] < cases.jsonl')
            print(json.dumps(review(iter(sys.stdin), publications=sys.argv[1:] != ['--cases-only'])))
    except (ValueError, KeyError, TypeError, ZeroDivisionError, OverflowError) as error:
        print(f'Independent math review failed: {error}', file=sys.stderr)
        sys.exit(1)

"""Independent answers for sorting debit and credit cards, and college money.

The answer is read from the public statements and choices. Nothing here
imports the generator.
"""
import json
import re

SUPPORTED = frozenset({"financial-terms-classify"})
CHOICE_REVIEW = "choice-response"


def require(ok, message):
    if not ok:
        raise ValueError(message)


DEBIT = {
    "The money comes straight out of a checking account.",
    "You can spend only what is in your account.",
    "The bank takes the purchase out of the account right away.",
    "The purchase is declined when the account does not have enough.",
    "The card spends money the person already has.",
}
CREDIT = {
    "You borrow the bank's money and repay it later.",
    "Interest may be charged if the balance is not paid in full.",
    "Each purchase is a loan that is paid back on a later bill.",
    "Paying the bill on time can build a credit history.",
    "The bank may add interest to a balance that is left unpaid.",
}


def solve_cards(public):
    response = public["response"]
    require(response["kind"] == "multi-part-choice", "Card rows are a match table")
    require(response["layout"] == "table", "Card rows use the table layout")
    blanks = response["blanks"]
    require(len(blanks) == 4, "Four statements")
    labels = [b["label"] for b in blanks]
    require(len(set(labels)) == 4, "Repeated statement")
    key = {}
    kinds = set()
    for blank in blanks:
        options = blank["options"]
        require([o["label"] for o in options] == ["Debit card", "Credit card"], "Shared columns")
        if blank["label"] in DEBIT:
            want = "Debit card"
        elif blank["label"] in CREDIT:
            want = "Credit card"
        else:
            raise ValueError(f"Unknown statement {blank['label']!r}")
        hits = [o["id"] for o in options if o["label"] == want]
        require(len(hits) == 1, "Column missing")
        key[blank["id"]] = hits[0]
        kinds.add(want)
    require(kinds == {"Debit card", "Credit card"}, "Both columns are used")
    ordered = {blank["id"]: key[blank["id"]] for blank in blanks}
    return json.dumps(ordered, separators=(",", ":"))


def solve_aid(public):
    prompt = public["prompt"]
    response = public["response"]
    require(response["kind"] == "choice", "College money is one choice")
    options = response["options"]
    require(len(options) == 4, "Four kinds")
    require(
        {o["label"] for o in options} == {"Student loan", "Work study", "Savings", "Grant"},
        "The four kinds",
    )
    # Repaid with interest: a loan. Pay from a job: work study. The person's
    # own money put aside: savings. Given for need, not repaid: a grant.
    repaid = re.search(r"\b(must repay|pay back|payments)\b", prompt)
    interest = "interest" in prompt
    job = re.search(r"\b(job|works ten hours)\b", prompt)
    own = re.search(r"\b(sets aside|puts part of|own money)\b", prompt)
    need = re.search(r"\b(little income|income is low|financial need)\b", prompt)
    not_repaid = re.search(r"\b(does not repay|never has to pay|Nothing has to be paid back)\b", prompt)
    found = []
    if repaid and interest and not not_repaid:
        found.append("Student loan")
    if job:
        found.append("Work study")
    if own:
        found.append("Savings")
    if need and not_repaid:
        found.append("Grant")
    require(len(found) == 1, "Unknown college-money situation")
    want = found[0]
    hits = [o["id"] for o in options if o["label"] == want]
    require(len(hits) == 1, want)
    return hits[0]


def solve(public):
    require(public["templateId"] in SUPPORTED, "Unexpected template")
    if public["response"]["kind"] == "multi-part-choice":
        return solve_cards(public)
    return solve_aid(public)


def review_problem(problem):
    answer = solve(problem["public"])
    require(answer == problem["answer"], "Financial-terms answer mismatch")
    hint = problem.get("hint", "")
    if problem["public"]["response"]["kind"] == "choice":
        correct = next(
            o["label"]
            for o in problem["public"]["response"]["options"]
            if o["id"] == answer
        )
        require(correct not in hint and correct not in problem["public"]["prompt"], "Answer leaked")
    return answer


def self_test():
    cards = {
        "public": {
            "templateId": "financial-terms-classify",
            "prompt": "Each row describes one way to pay.",
            "response": {
                "kind": "multi-part-choice",
                "layout": "table",
                "blanks": [
                    {
                        "id": "r1",
                        "label": "The money comes straight out of a checking account.",
                        "options": [
                            {"id": "a", "label": "Debit card"},
                            {"id": "b", "label": "Credit card"},
                        ],
                    },
                    {
                        "id": "r2",
                        "label": "You borrow the bank's money and repay it later.",
                        "options": [
                            {"id": "a", "label": "Debit card"},
                            {"id": "b", "label": "Credit card"},
                        ],
                    },
                    {
                        "id": "r3",
                        "label": "Interest may be charged if the balance is not paid in full.",
                        "options": [
                            {"id": "a", "label": "Debit card"},
                            {"id": "b", "label": "Credit card"},
                        ],
                    },
                    {
                        "id": "r4",
                        "label": "You can spend only what is in your account.",
                        "options": [
                            {"id": "a", "label": "Debit card"},
                            {"id": "b", "label": "Credit card"},
                        ],
                    },
                ],
            },
        }
    }
    require(
        solve(cards["public"]) == '{"r1":"a","r2":"b","r3":"b","r4":"a"}',
        "Acceptance rows",
    )
    loan = {
        "templateId": "financial-terms-classify",
        "prompt": "She must repay that money later, and interest is added.",
        "response": {
            "kind": "choice",
            "options": [
                {"id": "option-a", "label": "Work study"},
                {"id": "option-b", "label": "Student loan"},
                {"id": "option-c", "label": "Savings"},
                {"id": "option-d", "label": "Grant"},
            ],
        },
    }
    require(solve(loan) == "option-b", "Loan row")
    rejected = 0
    try:
        solve_aid(
            {
                "templateId": "financial-terms-classify",
                "prompt": "A mystery payment.",
                "response": loan["response"],
            }
        )
    except ValueError:
        rejected += 1
    require(rejected == 1, "Unknown situation rejected")

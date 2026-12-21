import { document, worked, type FinanceTask } from "./financial-algebra-kit";

export const records: FinanceTask[] = [
  {
    id: "fa-invoice",
    skill: "fa-bank-services",
    title: "What changes when an order is corrected?",
    document: true,
    goal: "Rebuild an invoice after a change in quantity.",
    reason: "Identify which charges stay fixed when goods are returned.",
    opening:
      "An invoice lists what the customer owes. Unit price means the price of one item. A credit on an invoice reduces the amount due. Here delivery is a single charge for the entire order.",
    bridge:
      "Four chairs at 30 dollars each plus 10 dollars delivery cost 130 dollars. Returning one chair removes 30 dollars. A fixed delivery charge stays on the bill, leaving 100 dollars due.",
    method: [
      "Multiply each quantity by the price beside it. Recalculate any changed row with its new quantity.",
      "Add the revised rows and the one-time delivery fee. Subtract money already paid to find the balance due.",
    ],
    rule: "With quantities $q_i$, prices $p_i$, delivery $F$ and payment $A$, the outstanding balance is $\\sum q_ip_i+F-A$. Returning $k$ items from one row subtracts $kp_i$.",
    pitfalls: [
      "A unit price describes one item. Add the products of quantity and price, not the price column alone.",
      "A deposit lowers the unpaid balance. It does not change the price of the goods.",
    ],
    coach:
      "Ask which row would change if two more items were returned, then which charges would stay fixed.",
    video:
      "Trace one row from quantity to price. Cross out returned items and keep delivery and the deposit on separate lines.",
    targets: ["balance", "credit"],
    difficulty: -1,
    make(r, alt) {
      const boxes = r(9, 24),
        cost = r(12, 38),
        bins = r(4, 12),
        unit = r(15, 55),
        fee = r(7, 29),
        returned = r(2, boxes - 3),
        paid = r(20, 80),
        due = (boxes - returned) * cost + bins * unit + fee - paid,
        credit = returned * cost;
      return worked(
        `The invoice lists original quantities and prices in dollars. A customer returns ${returned} boxes for full credit. Delivery stays at ${fee} dollars. The customer already paid ${paid} dollars. There is no tax.`,
        alt
          ? [
              "By how many dollars does the return reduce the bill?",
              credit,
              "Dollars",
            ]
          : ["How much is left to pay?", due, "Dollars"],
        `Use the Boxes row. For the ${returned} boxes returned, identify the price of one box.`,
        [
          `The credit is $${returned}\\times${cost}=${credit}$ dollars. That leaves $${boxes}-${returned}=${boxes - returned}$ boxes.`,
          `The remaining goods cost $${boxes - returned}\\times${cost}+${bins}\\times${unit}=${due - fee + paid}$ dollars.`,
          `Charge delivery once and subtract the payment. The amount due is $${due - fee + paid}+${fee}-${paid}=${due}$ dollars.`,
        ],
        "Corrected order",
        ["Item", "Kept", "Each", "Cost"],
        [
          ["Boxes", boxes - returned, cost, (boxes - returned) * cost],
          ["Bins", bins, unit, bins * unit],
        ],
        [
          "Reduce only the returned quantity.",
          "Prices stay unchanged.",
          "Add the row costs before adjusting for delivery and payment.",
        ],
        document(
          "Original invoice in dollars",
          ["Item", "Quantity", "Each"],
          [
            ["Boxes", boxes, cost],
            ["Bins", bins, unit],
          ],
        ),
      );
    },
  },
  {
    id: "fa-bank-reconcile",
    skill: "fa-bank-services",
    title: "Why do two account balances disagree?",
    document: true,
    goal: "Reconcile a bank statement with a personal register.",
    reason: "Distinguish a timing difference from an unrecorded charge.",
    opening:
      "A statement shows transactions the bank has processed. A register is the customer’s own list. An outstanding check is already in the register but has not cleared the bank. A deposit in transit is a deposit the bank has yet to post.",
    bridge:
      "The bank shows 300 dollars, but a 50-dollar check is outstanding. The register shows 255 because it omits a 5-dollar bank fee. Adjust the bank side to $300-50$ and the register to $255-5$. Both give 250 dollars.",
    method: [
      "Start from the statement. Add deposits the bank has yet to record, then subtract outstanding checks.",
      "On the register side, enter any fees or credits missing there. Equate the two adjusted balances to find a missing entry.",
    ],
    rule: "For statement balance $S$, deposit in transit $D$, outstanding check $C$, register $R$ and omitted fee $F$, reconciliation means $S+D-C=R-F$ if those are the only differences.",
    pitfalls: [
      "An outstanding check is already in the register. Subtracting it from both sides counts it twice.",
      "A fee on the statement has already reduced the bank balance. Apply it only to the register.",
    ],
    coach:
      "Ask which record already includes each transaction before deciding which side to change.",
    video:
      "Put the two records side by side. Move a pending check and a missing fee onto opposite sides until the balances agree.",
    targets: ["balance", "fee"],
    make(r, alt) {
      const bank = r(51, 190) * 10,
        pending = r(35, 420),
        check = r(29, 380),
        fee = r(4, 33),
        balance = bank + pending - check,
        reg = balance + fee;
      return worked(
        `The register already includes a pending deposit of ${pending} dollars and an outstanding check for ${check} dollars. Neither has reached the bank statement. A fee recorded only by the bank is the sole other difference.`,
        alt
          ? ["How large is the missing fee?", fee, "Dollars"]
          : ["What is the reconciled balance?", balance, "Dollars"],
        `Adjust the statement for the ${pending}-dollar deposit and the ${check}-dollar check first.`,
        [
          `The bank balance after both pending items is $${bank}+${pending}-${check}=${balance}$ dollars.`,
          `The register is higher by $${reg}-${balance}=${fee}$ dollars. That difference is the missing fee.`,
          `Subtracting it from the register gives $${reg}-${fee}=${balance}$ dollars, matching the adjusted statement.`,
        ],
        "Two ways to the same balance",
        ["Record", "Start", "Change", "End"],
        [
          ["Bank", bank, pending - check, balance],
          ["Book", reg, -fee, balance],
        ],
        [
          "Begin with the two reported balances.",
          "Apply only the entries missing on that side.",
          "Check that both results agree.",
        ],
        document(
          "Reported balances",
          ["Record", "Dollars"],
          [
            ["Bank", bank],
            ["Register", reg],
          ],
        ),
      );
    },
  },
  {
    id: "fa-pay-slip",
    skill: "fa-bank-services",
    title: "What will reach the bank account?",
    document: true,
    goal: "Separate current deductions from cumulative pay records.",
    reason:
      "Explain why a check may differ from the increase in year-to-date gross pay.",
    opening:
      "Gross pay is earnings before deductions. Net pay is what remains afterward. A payslip often shows both this period and the running total since the start of the year. The running total includes the current period.",
    bridge:
      "Earnings to date rise from 800 to 1,000 dollars. This check therefore starts at 200 dollars. With 30 withheld and 10 set aside for benefits, 160 dollars reach the bank.",
    method: [
      "Subtract the previous cumulative amount from the current one separately for wages and each deduction.",
      "Take the current deductions from current wages. Reconcile by subtracting the two cumulative net pay figures.",
    ],
    rule: "If cumulative earnings and deductions are $E$ and $D$, net pay this period is $(E_2-E_1)-(D_2-D_1)$. Regrouping gives $(E_2-D_2)-(E_1-D_1)$.",
    pitfalls: [
      "The new cumulative amount includes earlier periods. It can be much larger than this check.",
      "A deduction that increased by 40 dollars takes 40 from this check even if the total to date is much higher.",
    ],
    coach:
      "Cover the current column. Ask why the previous column alone cannot identify this month’s deposit.",
    video:
      "Subtract successive cumulative columns. Label each difference and regroup the rows to check the deposit by a second route.",
    targets: ["net", "rate"],
    make(r, alt) {
      const gross = r(6, 32) * 100,
        rate = r(8, 26),
        tax = (rate * gross) / 100,
        benefit = r(21, 147),
        prior = r(9, 94) * 100,
        oldTax = (r(4, 16) * prior) / 100,
        oldBenefit = r(11, 86) * 5;
      return worked(
        `Cumulative gross pay stood at ${prior} dollars before this pay period. The payslip shows the totals before and after it. Tax and benefits are the only deductions. All net pay is deposited into one account.`,
        alt
          ? [
              "What percent of this period’s gross pay was withheld for tax alone?",
              rate,
              "Percent",
            ]
          : [
              "How many dollars are deposited for this pay period?",
              gross - tax - benefit,
              "Dollars",
            ],
        `For this period, subtract ${prior} from the new cumulative gross. Repeat for the deductions.`,
        [
          `Gross pay increased by $${prior + gross}-${prior}=${gross}$ dollars. Tax increased by $${oldTax + tax}-${oldTax}=${tax}$ dollars.`,
          `That tax represents $${tax}\\div${gross}\\times100=${rate}$ percent of gross pay. Benefits increased by $${oldBenefit + benefit}-${oldBenefit}=${benefit}$ dollars.`,
          `The bank receives $${gross}-${tax}-${benefit}=${gross - tax - benefit}$ dollars.`,
        ],
        "From cumulative to current pay",
        ["Line", "Before", "After", "Change"],
        [
          ["Gross", prior, prior + gross, gross],
          ["Tax", oldTax, oldTax + tax, tax],
          ["Benefits", oldBenefit, oldBenefit + benefit, benefit],
        ],
        [
          "Read the previous totals.",
          "These totals include the new check.",
          "Use the differences to calculate this period’s pay.",
        ],
        document(
          "Cumulative payslip in dollars",
          ["Line", "Before", "After"],
          [
            ["Gross", prior, prior + gross],
            ["Tax", oldTax, oldTax + tax],
            ["Benefits", oldBenefit, oldBenefit + benefit],
          ],
        ),
      );
    },
  },
];

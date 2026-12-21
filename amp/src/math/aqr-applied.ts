import { ledger, type QuantitativeTask } from "./aqr-kit";

export const applied: QuantitativeTask[] = [
  {
    id: "aq-precision",
    skill: "aq-calibration",
    level: -1,
    title: "Which digits belong in the report?",
    goal: "Round a small measurement to a requested number of significant figures.",
    transfer:
      "Recognize why a leading zero locates a digit without counting as a measured digit.",
    opening:
      "Significant figures count the digits used to report a measurement, starting at the first nonzero digit. Leading zeros set the scale. A zero between measured digits counts.",
    headline: "Two digits beyond the leading zeros",
    bridge:
      "A sample weighs 0.004782 grams. The first significant digit is 4. To keep two significant figures, keep 4 and 7, then use the 8 to round up to 0.0048 grams. The answer is still between 0.004 and 0.005 grams.",
    method: [
      "Read from the left to the first nonzero digit. Count from that digit, including any zeros that follow.",
      "Identify the place of the last digit to keep. Look only at the next digit to decide whether to round up.",
      "Restore the decimal point and leading zeros. Check that the rounded amount is close to the reading.",
    ],
    watch:
      "Two significant figures can require many decimal places for a small quantity.",
    limit:
      "A precise display can be inaccurate. A reference sample with known mass is needed to test whether a scale reads high or low.",
    rule: "For conventional rounding of a positive measurement, the first discarded digit rounds the retained part up if it is 5 or greater. The rounding error is at most half a unit of the last retained place.",
    coach:
      "Convert the small mass to milligrams and round again. Compare the result after converting back.",
    targets: ["two", "three"],
    make(r, three) {
      const places = r(1, 3),
        a = r(1, 9),
        b = three ? r(0, 9) : r(1, 8),
        c = three ? r(1, 8) : r(0, 9),
        d = r(1, 9),
        kept = three ? 100 * a + 10 * b + c : 10 * a + b,
        digit = three ? d : c,
        extra = digit >= 5 ? 1 : 0,
        raw =
          "0." + "0".repeat(places) + String(1000 * a + 100 * b + 10 * c + d),
        rounded = "0." + "0".repeat(places) + String(kept + extra),
        n = three ? 3 : 2;
      return {
        prompt: `A balance reads ${raw} grams. Report this mass in grams to ${n} significant figures. If the next digit is 5, round up.`,
        answer: Number(rounded),
        label: "Grams",
        hint: `In ${raw}, find the first nonzero digit before counting ${n} significant figures.`,
        explanation: [
          `The zeros before ${a} place the decimal. Start counting with ${a}.`,
          `The first ${n} significant figures form the digits ${kept}. The next digit is ${digit}, so ${extra ? "raise the last retained digit by one" : "keep the retained digits unchanged"}.`,
          `Keeping the decimal point in place gives ${rounded} grams. The reading and report have the same number of leading zeros.`,
        ],
        walkthrough: ledger(
          "Digits at the reporting boundary",
          "Report",
          ["Keep", "Next", "Use"],
          [["Digits", kept, digit, kept + extra]],
          [
            "Count from the first nonzero digit.",
            "Read just past the last retained place.",
            "Round the retained digits before restoring the leading zeros.",
          ],
        ),
      };
    },
  },
  {
    id: "aq-repeats",
    skill: "aq-calibration",
    level: 0,
    title: "A scale that agrees with itself",
    goal: "Measure the spread and the signed error of repeated readings against a reference.",
    transfer: "Identify a consistent offset that a small range can hide.",
    opening:
      "Accuracy describes closeness to a reference value. Precision describes how closely repeated readings agree. The range measures the distance between extremes. The mean error compares the average reading with the reference.",
    headline: "Three identical readings",
    bridge:
      "A 50 gram reference gives readings of 52, 52 and 52 grams. Their range is zero. Yet the mean is 2 grams high. Repeating the measurement with the same faulty scale will not necessarily remove that offset.",
    method: [
      "For the range, subtract the lowest reading from the highest.",
      "For the average, add all three readings and divide by three.",
      "Subtract the reference mass from that average. A negative error means the scale reads low on average.",
    ],
    watch:
      "A small spread tells you about repeatability. Check the reference before making a claim about accuracy.",
    limit:
      "Three readings at one mass cannot show that a scale has the same error at every mass.",
    rule: "For readings with mean $\\bar x$ and reference value $v$, the signed mean error is $\\bar x-v$. Adding a constant to each reading shifts the mean by that constant and leaves the range unchanged.",
    coach:
      "Ask which error could be fixed by subtracting a constant from every reading and which would persist.",
    targets: ["error", "range"],
    make(r, range) {
      const reference = r(8, 60) * 10,
        offset = r(7, 19) * (r(0, 1) ? -1 : 1),
        avg = reference + offset,
        d = r(2, 4),
        low = avg - d,
        high = avg + d + 1,
        readings = [low, avg - 1, high];
      for (let i = 2; i > 0; i--) {
        const j = r(0, i);
        [readings[i], readings[j]] = [readings[j]!, readings[i]!];
      }
      const [first, second, third] = readings as [number, number, number];
      return {
        prompt: `A reference mass is ${reference} grams. A scale reads ${first}, ${second} and ${third} grams on three trials. What is the ${range ? "range of the readings" : "signed mean error, average reading minus reference mass"}, in grams?`,
        answer: range ? high - low : offset,
        label: "Grams",
        hint: range
          ? `Order the readings ${first}, ${second} and ${third}. Which two are farthest apart?`
          : `Average the three readings ${first}, ${second} and ${third} before comparing with the reference.`,
        explanation: [
          `The range is $${high}-${low}=${high - low}$ grams.`,
          `The mean reading is $(${first}+${second}+${third})/3=${avg}$ grams.`,
          `Compared with the reference, the error is $${avg}-${reference}=${offset}$ grams. Even the closest reading is ${offset > 0 ? "above" : "below"} the reference.`,
          range
            ? `The spread across trials is ${high - low} grams regardless of that offset.`
            : `The sign indicates that the scale reads ${offset > 0 ? "high" : "low"} on average.`,
        ],
        walkthrough: ledger(
          "Readings against a reference in grams",
          "Trial",
          ["Read", "Known", "Error"],
          [
            ["First", first, reference, first - reference],
            ["Second", second, reference, second - reference],
            ["Third", third, reference, third - reference],
          ],
          [
            "Compare the readings to find the spread.",
            "The reference stays fixed across all trials.",
            "Subtract the reference from each reading. The errors all have the same sign.",
          ],
        ),
      };
    },
  },
  {
    id: "aq-coordinate-shift",
    skill: "aq-matrix-applications",
    level: -1,
    title: "Shifting a whole drawing",
    goal: "Apply a translation to a coordinate matrix and undo it by subtraction.",
    transfer:
      "Explain why adding the same shift to each point preserves distances.",
    opening:
      "A matrix is a rectangular array of numbers. Store each point in its own column with its horizontal coordinate on top and its vertical coordinate below. A translation slides every point the same distance in the same direction. Its matrix repeats the same column for each point.",
    headline: "Slide two corners together",
    bridge:
      "Two corners have horizontal coordinates 3 and 8. Slide both 4 units to the right and their new coordinates are 7 and 12. Both pairs differ by 5. Subtracting 4 from the new coordinates restores the original ones.",
    method: [
      "Use one corner to recover the horizontal and vertical shifts by subtracting its old coordinates from its new coordinates.",
      "Repeat the shift column for every corner. Add entries in matching positions to move forward and subtract to undo the move.",
      "Check that the difference between corresponding corner coordinates is unchanged.",
    ],
    watch:
      "Keep each corner in its own column. Subtract old from new to find the actual direction of motion.",
    limit:
      "A translation matrix here is added to the coordinate array. A rotation about the origin uses matrix multiplication.",
    rule: "With point columns $P$ and repeated displacement columns $D$, translated coordinates are $Q=P+D$. Undo the translation with $P=Q-D$.",
    coach: "Draw both pairs of points and compare the changes along each axis.",
    targets: ["forward", "undo"],
    make(r, undo) {
      const a = r(2, 14),
        b = r(3, 13),
        dx = r(2, 8) * (r(0, 1) ? 1 : -1),
        dy = r(2, 8) * (r(0, 1) ? 1 : -1),
        vertical = r(0, 1) === 1,
        c = r(16, 28),
        d = r(16, 28),
        vx = undo ? c + dx : c,
        vy = undo ? d + dy : d,
        delta = vertical ? dy : dx,
        operand = delta < 0 ? `(${delta})` : String(delta),
        original = vertical ? d : c,
        axis = vertical ? "vertical" : "horizontal",
        matrix = (x: number, y: number) =>
          `\\begin{bmatrix}${x}\\\\${y}\\end{bmatrix}`;
      return {
        prompt: `A drawing stores corners in columns, horizontal coordinate above vertical. After a slide, the first column changes from $${matrix(a, b)}$ to $${matrix(a + dx, b + dy)}$. The second column ${undo ? "after" : "before"} the slide is $${matrix(vx, vy)}$. What is the ${undo ? "original" : "new"} ${axis} coordinate of the second corner?`,
        label: vertical ? "Vertical coordinate" : "Horizontal coordinate",
        answer: undo ? original : original + delta,
        hint: `Compare ${a} with ${a + dx} and ${b} with ${b + dy} in the first column. Find each signed change.`,
        explanation: [
          `The horizontal shift is $${a + dx}-${a}=${dx}$. The vertical shift is $${b + dy}-${b}=${dy}$.`,
          `The shift matrix has top row $(${dx},${dx})$ and bottom row $(${dy},${dy})$. Both corners move together.`,
          undo
            ? `Undo the ${axis} shift. The original coordinate was $${original + delta}-${operand}=${original}$.`
            : `Add the ${axis} shift to the second corner. Its new coordinate is $${original}+${operand}=${original + delta}$.`,
          `The horizontal separation is ${c - a} units and the vertical separation is ${d - b} units both before and after the slide.`,
        ],
        walkthrough: ledger(
          "Both columns move together",
          "Row",
          ["Before", "Shift", "After"],
          [
            ["Across", `${a}, ${c}`, `${dx}, ${dx}`, `${a + dx}, ${c + dx}`],
            ["Up", `${b}, ${d}`, `${dy}, ${dy}`, `${b + dy}, ${d + dy}`],
          ],
          [
            "The two entries in each row refer to the first and second corners.",
            "Repeat the same shift for both corners.",
            "Add the rows to move forward. Subtract the shift to go back.",
          ],
        ),
      };
    },
  },
  {
    id: "aq-loading",
    skill: "aq-matrix-applications",
    level: 0,
    title: "Updating stock before loading a truck",
    goal: "Subtract outgoing stock in matching entries and multiply each resulting row by a column of masses.",
    transfer:
      "Check the units of a matrix product before using it to plan capacity.",
    opening:
      "An inventory matrix can keep each location in one row and each type of crate in one column. A shipment changes those counts. Multiply each remaining count by the mass of its own type to find the weight to transport.",
    headline: "One row meets one column",
    bridge:
      "A depot holds 5 small crates and 3 large ones. Dispatching 2 small and 1 large leaves 3 small and 2 large. If each small crate has mass 4 kg and each large one 9 kg, the remaining mass is $3\\times4+2\\times9=30$ kg.",
    method: [
      "Subtract the dispatch matrix from the inventory in matching positions.",
      "Multiply each row of remaining counts by the column of masses in the same type order. Add the products within the row.",
      "For both locations together, add the two row results and check by totaling each crate type first.",
    ],
    watch:
      "Multiply each count by its own mass before combining types. A total count alone cannot give the load.",
    limit:
      "The calculated mass excludes any pallets or containers not included in the stated crate masses.",
    rule: "For inventory $A$, dispatch $D$ and the mass column $m$, the load column is $(A-D)m$. Subtracting dispatched mass from original mass gives the same result, $Am-Dm$.",
    coach:
      "Ask which single entry changes when the east depot sends out one more large crate.",
    targets: ["west", "both"],
    make(r, both) {
      const a = r(10, 19),
        b = r(9, 16),
        c = r(10, 20),
        d = r(10, 18),
        e = r(2, 7),
        f = r(2, 6),
        g = r(2, 8),
        h = r(2, 6),
        s = r(3, 8),
        l = r(9, 15),
        east = (a - e) * s + (b - f) * l,
        west = (c - g) * s + (d - h) * l;
      return {
        prompt: `Matrix rows are East and West depots, in that order. Columns count small then large crates. Stock is $\\begin{bmatrix}${a}&${b}\\\\${c}&${d}\\end{bmatrix}$ and dispatch is $\\begin{bmatrix}${e}&${f}\\\\${g}&${h}\\end{bmatrix}$. Small crates weigh ${s} kg each and large crates ${l} kg each. What minimum truck capacity in kilograms would carry all remaining crates ${both ? "from the two depots combined" : "from West"} in one load?`,
        label: "Kilograms",
        answer: both ? east + west : west,
        hint: `At West, subtract ${g} from ${c} and ${h} from ${d}. Keep the crate types in order.`,
        explanation: [
          `The updated East row is $(${a}-${e},${b}-${f})=(${a - e},${b - f})$. The updated West row is $(${c}-${g},${d}-${h})=(${c - g},${d - h})$.`,
          `Multiply each row by the column with ${s} kg first and ${l} kg second. East has $${a - e}\\times${s}+${b - f}\\times${l}=${east}$ kg.`,
          `West has $${c - g}\\times${s}+${d - h}\\times${l}=${west}$ kg.`,
          both
            ? `Together the depots hold $${east}+${west}=${east + west}$ kg.`
            : `Only the West row contributes to the requested ${west} kg.`,
        ],
        walkthrough: ledger(
          "Mass after dispatch",
          "Depot",
          ["Small", "Large", "kg"],
          [
            ["East", a - e, b - f, east],
            ["West", c - g, d - h, west],
            ["Both", a - e + c - g, b - f + d - h, east + west],
          ],
          [
            "Subtract the dispatched small crates.",
            "Repeat for large crates in the same row order.",
            "Multiply the counts by the corresponding masses and add.",
          ],
        ),
      };
    },
  },
  {
    id: "aq-drawdown",
    skill: "aq-cash-flows",
    level: 0,
    title: "Funding a planned withdrawal",
    goal: "Work backward from a required closing balance through a withdrawal and a growth factor.",
    transfer:
      "Find the amount needed to fund the same withdrawal at an earlier date.",
    opening:
      "A withdrawal removes money from an account. Work backward by undoing the last action first. Adding money back reverses a withdrawal. Dividing by the growth factor reverses the growth.",
    headline: "Which operation happened last?",
    bridge:
      "An account grows 10%, pays out 20 dollars and ends with 90 dollars. Just before the payout it held 110 dollars. The starting balance was $110\\div1.1=100$ dollars. Check by growing 100 dollars to 110 and removing 20.",
    method: [
      "Write the payment date next to the growth date. Start with the required ending amount.",
      "For an end payment, restore it before dividing by the growth factor. For a beginning payment, reverse the growth first and restore the payment last.",
      "Run the original sequence forward. Check the payout and the remaining reserve.",
    ],
    watch:
      "Cash taken out at the start cannot earn that period’s return. Put each payment back at its own date.",
    limit:
      "These calculations assume a known return for one period and no extra fees. Changing either changes the amount required.",
    rule: "For reserve $R$, withdrawal $W$ and positive growth factor $g$, start with $(R+W)/g$ if withdrawing at the end. Withdrawing first requires $R/g+W$.",
    coach:
      "Ask whether the opening amount should be larger if the payout comes first. Explain where the missing interest went.",
    targets: ["end", "start"],
    make(r, start) {
      const rate = r(2, 12),
        factor = (100 + rate) / 100,
        net = 100 * r(15, 72),
        step = r(3, 10),
        pay = step * (100 + rate),
        final = (net / 100) * (100 + rate),
        opening = net + (start ? pay : 100 * step);
      return {
        prompt: `An account must end the year with ${final} dollars after a single withdrawal of ${pay} dollars. It earns ${rate}% once at year-end. Withdraw the money ${start ? "at the beginning of the year, before growth" : "at year-end, just after growth"}. No other transactions occur. How many dollars must be in the account before either action?`,
        answer: opening,
        label: "Opening dollars",
        hint: `Start at the final ${final} dollars. Was the last action the ${pay} dollar withdrawal or the ${rate}% growth?`,
        explanation: [
          `Each dollar left invested grows to $1+${rate}/100=${factor}$ dollars.`,
          start
            ? `Reverse growth first. The amount left invested was $${final}\\div${factor}=${net}$ dollars.`
            : `Restore the withdrawal first. After growth there were $${final}+${pay}=${final + pay}$ dollars.`,
          start
            ? `Restore the opening withdrawal to get $${net}+${pay}=${opening}$ dollars.`
            : `Reverse growth to get $${final + pay}\\div${factor}=${opening}$ dollars.`,
          start
            ? `Checking forward gives $(${opening}-${pay})\\times${factor}=${final}$ dollars.`
            : `Checking forward gives $${opening}\\times${factor}-${pay}=${final}$ dollars.`,
        ],
        walkthrough: ledger(
          "Work backward in dollars",
          "Action",
          ["After", "Before"],
          [
            [start ? "Growth" : "Payout", final, start ? net : final + pay],
            [start ? "Payout" : "Growth", start ? net : final + pay, opening],
          ],
          [
            "Read the events in reverse order.",
            "Undo each event to find the earlier balance.",
          ],
        ),
      };
    },
  },
  {
    id: "aq-deposit-timing",
    skill: "aq-cash-flows",
    level: 1,
    title: "The extra period a deposit earns",
    goal: "Compare two schedules with equal contributions made at different times.",
    transfer:
      "Explain why moving every deposit one period earlier multiplies the final balance by the growth factor.",
    opening:
      "A deposit earns a return only after it enters the account. Moving each contribution from the end to the beginning of its period adds one growth step to every contribution.",
    headline: "Same deposits, different dates",
    bridge:
      "Deposit 100 dollars at each of two year-ends in an account earning 10% annually. At the second year-end the first deposit is worth 110 dollars and the second is worth 100. Deposit at each year’s start instead and their values are 121 and 110. The extra year earns $231-210=21$ dollars.",
    method: [
      "Make a row for each contribution. Count the annual credits between its deposit date and the final date.",
      "Multiply the deposit by the growth factor once per credit. Add the values for one schedule.",
      "Repeat for the other schedule, then subtract to measure the timing advantage.",
    ],
    watch:
      "A deposit made immediately after the final interest credit contributes principal and earns no interest by that date.",
    limit:
      "The same factor relates the schedules only if the annual rate stays fixed and there are no other charges.",
    rule: "For deposit $D$ and annual factor $g$, two end deposits accumulate to $Dg+D$. Two beginning deposits accumulate to $Dg^2+Dg=g(Dg+D)$.",
    coach:
      "Point to each interest credit on a two-year timeline. Which deposits are present at that instant?",
    targets: ["gap", "early"],
    make(r, early) {
      const rate = r(2, 10),
        dep = 100 * r(3, 23),
        factor = (100 + rate) / 100,
        once = (dep / 100) * (100 + rate),
        twice = (once * (100 + rate)) / 100,
        late = dep + once,
        total = (once * 100 + once * (100 + rate)) / 100,
        gap = ((dep / 100) * ((100 + rate) ** 2 - 10000)) / 100;
      return {
        prompt: `Two accounts start empty and earn ${rate}% at each year-end. Both receive ${dep} dollars twice. One receives it at the start of each of two years. The other receives it at the end of each year, just after interest. At the end of the second year, after interest and all deposits, ${early ? "how many dollars are in the first account" : "how many more dollars are in the first account than in the second"}?`,
        label: "Dollars",
        answer: early ? total : gap,
        hint: `For each ${dep} dollar deposit, count how many ${rate}% interest credits come after it.`,
        explanation: [
          `After one credit a deposit is worth $${dep}\\times${factor}=${once}$ dollars. Two credits give $${once}\\times${factor}=${twice}$ dollars.`,
          `The two beginning deposits receive two credits and one credit. Their total is $${twice}+${once}=${total}$ dollars.`,
          `The two end deposits receive one credit and no credits. Their total is $${once}+${dep}=${late}$ dollars.`,
          `The earlier schedule adds $${total}-${late}=${gap}$ dollars in interest.`,
        ],
        walkthrough: ledger(
          "Value at the second year-end in dollars",
          "Deposit",
          ["Start", "End"],
          [
            ["First", twice, once],
            ["Second", once, dep],
            ["Total", total, late],
          ],
          [
            "Beginning deposits earn two credits and one credit.",
            "End deposits earn one credit and none. Compare the totals.",
          ],
        ),
      };
    },
  },
];

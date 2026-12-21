import { ledger, type QuantitativeTask } from "./aqr-kit";

export const measures: QuantitativeTask[] = [
  {
    id: "aq-density",
    skill: "aq-indirect-estimates",
    level: -1,
    title: "From sample plots to a field",
    goal: "Estimate an unseen count from a measured area.",
    transfer: "Decide whether to include the sampled region in a total.",
    opening:
      "Density is a count per unit of area. A random sample gives an estimate of average density when its plots give every part of the field a fair chance to be counted.",
    headline: "Where did the first twelve go?",
    bridge:
      "A meadow covers 30 square meters. In 3 square meters you count 12 daisies, about $12\\div3=4$ per square meter. The whole meadow might hold $30\\times4=120$. You have counted 12 of them, so the estimate for the rest is $120-12=108$.",
    method: [
      "Divide the count by the area observed to find a rate per square meter.",
      "Multiply that rate by the requested area. For unseen plants use only the area outside the sample.",
      "Check that the estimate for the rest plus the observed count gives the whole estimate.",
    ],
    watch:
      "Subtract areas from areas or counts from counts. Keep the unit with each quantity.",
    limit:
      "A sample taken only beside a stream could overstate density across a dry field. Check how the plots were chosen.",
    rule: "With $c$ plants counted in area $a$, the estimated count for area $A$ is $A\\cdot c/a$. This assumes comparable average density.",
    coach:
      "Ask what happens if the sample area doubles and its count also doubles. The estimated density stays fixed.",
    targets: ["unseen", "whole"],
    make(r, whole) {
      const area = r(4, 18),
        rate = r(3, 24),
        observed = area * rate,
        total = area * r(5, 35),
        rest = total - area,
        target = whole ? total : rest,
        answer = target * rate;
      return {
        prompt: `On a field of ${total} square meters, random plots covering ${area} square meters contain ${observed} seedlings. Use the sample density. How many seedlings do you estimate ${whole ? "in the entire field" : "outside the sampled plots"}?`,
        label: "Seedlings",
        hint: `Spread the ${observed} seedlings evenly over ${area} square meters. What is the count per square meter?`,
        answer,
        explanation: [
          `The sample density is $${observed}\\div${area}=${rate}$ seedlings per square meter.`,
          whole
            ? `The ${total} square meters already include the sampled plots.`
            : `Outside the plots there are $${total}-${area}=${rest}$ square meters.`,
          `At that rate the estimate is $${target}\\times${rate}=${answer}$ seedlings.`,
          `The two regions account for $${observed}+${rest * rate}=${total * rate}$ seedlings in the whole field.`,
        ],
        walkthrough: ledger(
          "Applying one density",
          "Region",
          ["Area", "Density", "Plants"],
          [
            ["Sample", area, rate, observed],
            ["Rest", rest, rate, rest * rate],
            ["All", total, rate, total * rate],
          ],
          [
            "Split the field into sampled and unseen areas in square meters.",
            "Use the sample count per square meter in both regions.",
            "Multiply each area by the rate. The counts add to the total.",
          ],
        ),
      };
    },
  },
  {
    id: "aq-recapture",
    skill: "aq-indirect-estimates",
    level: 1,
    title: "How many fish live in a pond?",
    goal: "Estimate a population by matching the marked fraction in a sample to the whole population.",
    transfer:
      "Explain which way the estimate moves when marked animals are unusually easy to catch.",
    opening:
      "A tag makes a fish recognizable on a second visit. If tagged fish mix throughout a closed pond and all fish have the same chance of being caught, the share with tags in a random catch estimates the share with tags in the pond.",
    headline: "One tag in every four",
    bridge:
      "Tag and release 20 fish. Later, 3 of 12 fish caught have tags. If about one quarter of the pond carries tags, the 20 tagged fish represent a quarter of about $4\\times20=80$ fish. The 3 recaptured fish are already among the 20. Finding 2 or 4 tags in that same catch instead would give estimates of 120 or 60 fish. Small samples can give very different estimates.",
    method: [
      "Divide the size of the second catch by its tagged count to estimate fish per tag.",
      "Multiply by the number tagged and released. This estimates the entire pond.",
      "For the untagged population, subtract all tags released. Check the resulting fraction against the catch.",
    ],
    watch:
      "Use the tags found on the second visit to calculate a fraction. Use the original release count to scale it up.",
    limit:
      "If tags make capture easier, the observed marked share can be too large, making the estimated population too small. With no tags recovered this calculation is undefined.",
    rule: "If $m$ of $n$ fish in the new sample carry tags and $M$ carry tags in the pond, then $m/n\\approx M/N$. For $m>0$ this gives $N\\approx Mn/m$.",
    coach:
      "Try the same second catch with twice as many tags recovered. Explain the smaller estimate without a formula.",
    targets: ["total", "untagged"],
    make(r, untagged) {
      const tagged = r(30, 95),
        found = r(3, 15),
        ratio = r(3, 10),
        sample = ratio * found,
        total = ratio * tagged;
      return {
        prompt: `Biologists tag and release ${tagged} fish. After mixing, a random catch of ${sample} fish contains ${found} tagged fish. No fish enter or leave, and all tags stay on. If the tagged share in the catch represents the pond, about how many ${untagged ? "untagged " : ""}fish are in the pond${untagged ? "" : " altogether"}?`,
        label: "Fish",
        hint: `In the catch of ${sample}, how many fish are there per tag recovered among the ${found} tags?`,
        answer: untagged ? total - tagged : total,
        explanation: [
          `The catch contains $${sample}\\div${found}=${ratio}$ fish per tag, counting each tagged fish too.`,
          `For ${tagged} tags in the pond this suggests $${tagged}\\times${ratio}=${total}$ fish in all.`,
          untagged
            ? `Remove the tagged fish from the estimate to get $${total}-${tagged}=${total - tagged}$ untagged fish.`
            : `As a check, $${tagged}/${total}=${found}/${sample}$, the fraction in the catch.`,
        ],
        walkthrough: ledger(
          "Scaling up the catch",
          "Group",
          ["Tags", "All", "Untagged"],
          [
            ["Catch", found, sample, sample - found],
            ["Pond", tagged, total, total - tagged],
          ],
          [
            "Count marked fish in each group.",
            "Apply the same number of fish per tag.",
            "Subtract the tagged fish in each row.",
          ],
        ),
      };
    },
  },
  {
    id: "aq-weighted",
    skill: "aq-composite-ratings",
    level: -1,
    title: "What a rating rewards",
    goal: "Compute a weighted score and measure the effect of changing priorities.",
    transfer: "Identify which criterion has more influence on a decision.",
    opening:
      "A weight tells how much a score counts in an average. A score with weight three has the same influence as three copies of that score. Divide by the total number of copies to stay on the original scale.",
    headline: "Two votes for comfort",
    bridge:
      "A shoe scores 90 for comfort and 60 for durability. Equal weights give 75. Giving comfort twice the weight gives $(90+90+60)\\div3=80$. The score moves 5 points toward the stronger rating, though the shoe has not changed.",
    method: [
      "Multiply each score by its weight. Add those products and divide by the sum of the weights.",
      "For a change in score, calculate the original equal-weight average too.",
      "Subtract the old score from the new one. Check that both averages fall between the original scores.",
    ],
    watch: "Divide by the total weight even when there are only two criteria.",
    limit:
      "Compare ratings computed with the same weights and scale. A different priority can reverse a ranking.",
    rule: "Scores $a$ and $b$ with positive weights $u$ and $v$ have weighted mean $(ua+vb)/(u+v)$. Multiplying both weights by the same factor preserves the mean.",
    coach:
      "Give durability the extra weight instead. Ask which direction the rating should move before calculating.",
    targets: ["score", "shift"],
    make(r, shift) {
      const w = r(2, 4),
        step = r(1, 4) * 2,
        low = r(45, 60),
        high = low + step * (w + 1),
        safety = r(0, 1) ? low : high,
        comfort = low + high - safety,
        sw = r(0, 1) ? 1 : w,
        cw = w + 1 - sw,
        score = (sw * safety + cw * comfort) / (w + 1),
        old = (low + high) / 2;
      return {
        prompt: `A bicycle earns ${safety} points for safety and ${comfort} for comfort on the same scale. A review gives safety weight ${sw} and comfort weight ${cw}. ${shift ? "What is the change in points, weighted rating minus equally weighted average? Keep the sign." : "What is the weighted average rating?"}`,
        label: "Points",
        answer: shift ? score - old : score,
        hint: `Multiply the ${safety} safety points by ${sw} and the ${comfort} comfort points by ${cw}. What is the total weight?`,
        explanation: [
          `The weighted sum is $${sw}\\times${safety}+${cw}\\times${comfort}=${score * (w + 1)}$.`,
          `There are $${w}+1=${w + 1}$ equal shares. The rating is $${score * (w + 1)}\\div${w + 1}=${score}$.`,
          shift
            ? `Equal weighting gives $(${high}+${low})\\div2=${old}$. The change is $${score}-${old}=${score - old}$ points.`
            : `The rating lies between ${low} and ${high}, closer to ${sw > cw ? "safety" : "comfort"} because it carries more weight.`,
        ],
        walkthrough: ledger(
          "Which score counts more?",
          "Test",
          ["Score", "Weight", "Product"],
          [
            ["Safety", safety, sw, sw * safety],
            ["Comfort", comfort, cw, cw * comfort],
            ["Total", "—", w + 1, score * (w + 1)],
          ],
          [
            "Start with scores on the same scale.",
            "Count how often each score enters the average.",
            "Divide the product total by the weight total.",
          ],
        ),
      };
    },
  },
  {
    id: "aq-index",
    skill: "aq-composite-ratings",
    level: 0,
    title: "Reading a price index",
    goal: "Compare the costs of a fixed basket with a base-year index.",
    transfer: "Distinguish an index level from a percentage change.",
    opening:
      "A price index sets the cost of a particular basket of goods in a base year to 100. Holding the basket fixed isolates the effect of changing prices.",
    headline: "What does 125 mean?",
    bridge:
      "A basket that once cost 40 dollars costs 50 dollars. The new cost is $50\\div40=1.25$ times the old cost. Its index is 125, a rise of 25% over the base year. The 100 points for the original cost are part of that 125. If the index later rises from 125 to 150, the increase relative to 125 is $25/125=0.2$, or 20%.",
    method: [
      "Use the same quantities in both years. Multiply quantity by unit price and add item costs.",
      "Divide the current total by the base total and multiply by 100.",
      "For the percentage change from the base, subtract 100 from the index.",
    ],
    watch:
      "The basket weights products by how much was spent on them in the base year. Averaging the two price changes equally can distort the result.",
    limit:
      "For a change between two years neither of which is the base, divide the index difference by the earlier index before converting to percent.",
    rule: "For a fixed basket costing $B$ in the base year and $C$ today, the index is $100C/B$. A value below 100 indicates a lower cost.",
    coach:
      "Ask how doubling every quantity changes each basket total, then explain why the index stays fixed.",
    targets: ["index", "change"],
    make(r, change) {
      const n = r(2, 12),
        ratio = r(2, 3),
        folders = n * ratio,
        base = 20 * r(1, 2),
        b = r(2, 4),
        a = base - ratio * b,
        d = r(1, 6) * (r(0, 1) ? 1 : -1) * (base / 20),
        old = n * base,
        now = old + n * d,
        gain = (d * 100) / base;
      return {
        prompt: `A basket holds ${n} notebooks and ${folders} folders. Base prices were ${a} dollars per notebook and ${b} dollars per folder. A notebook now costs ${a + d} dollars and the folder price is unchanged. ${change ? "What is the percent change in basket cost from the base year? Use a negative sign for a drop." : "What is the new basket price index if the base year is 100?"}`,
        label: change ? "Percent change" : "Index",
        answer: change ? gain : 100 + gain,
        hint: `Find the base cost of ${n} notebooks at ${a} dollars each and ${folders} folders at ${b} dollars each.`,
        explanation: [
          `The base cost was $${n}\\times${a}+${folders}\\times${b}=${old}$ dollars.`,
          `With the same quantities the new cost is $${n}\\times${a + d}+${folders}\\times${b}=${now}$ dollars.`,
          `Relative to a base of 100 the index is $100\\times${now}\\div${old}=${100 + gain}$.`,
          `The change of $${100 + gain}-100=${gain}$ index points means a ${Math.abs(gain)}% ${gain > 0 ? "increase" : "decrease"} from the base.`,
        ],
        walkthrough: ledger(
          "Cost in dollars",
          "Item",
          ["Count", "Base", "Today"],
          [
            ["Notebooks", n, n * a, n * (a + d)],
            ["Folders", folders, folders * b, folders * b],
            ["Basket", n + folders, old, now],
          ],
          [
            "Keep the quantities fixed.",
            "Use base prices for the first total.",
            "Change the notebook price and compare totals.",
          ],
        ),
      };
    },
  },
];

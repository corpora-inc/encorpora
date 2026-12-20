/** The linked preparation page gives the objective. These notes describe the
 * match to the named AMP practice types in targets.json. A direct match
 * applies to the stated task, not to every activity in the lesson. */
type Review = {
  standard: string;
  coverage: "partial" | "direct";
  note: string;
};
const triangle: Review = {
  standard: "6.G.A.1",
  coverage: "partial",
  note: "Calculate area from the base and perpendicular height. Put two copies of the triangle together to explain why the formula divides by two.",
};
export const checked: Record<string, Review> = {
  "gk-u7-l8": {
    standard: "K.MD.A.2",
    coverage: "direct",
    note: "Read a balance to compare two weights. Ask how the lower pan shows which object is heavier.",
  },
  "g1-u7-l15": {
    standard: "1.MD.B.3",
    coverage: "partial",
    note: "Read an analog clock on the hour or half hour. Have students write the matching digital time and explain the hour hand's position.",
  },
  "g2-u8-l3": {
    standard: "2.OA.C.3",
    coverage: "partial",
    note: "Pair the counters. Ask students to use the number left over to explain whether the total is odd or even.",
  },
  "g3-u5-l15": {
    standard: "3.NF.A.3.d",
    coverage: "direct",
    note: "Compare fractions with equal denominators. Ask why more pieces mean a greater amount when the pieces and wholes are the same size.",
  },
  "g4-u1-l1": {
    standard: "4.OA.B.4",
    coverage: "partial",
    note: "Identify multiples of a given side length. Sketch rectangles with that side to explain why each selected area works.",
  },
  "g4-u1-l2": {
    standard: "4.OA.B.4",
    coverage: "partial",
    note: "List all factor pairs. Draw the corresponding rectangles of a fixed area and decide which drawings differ only by a turn.",
  },
  "g4-u1-l3": {
    standard: "4.OA.B.4",
    coverage: "partial",
    note: "Connect prime and composite classifications to lists of factor pairs. Ask why 1 belongs to neither group. Some practice values exceed 100.",
  },
  "g4-u2-l8": {
    standard: "4.NF.A.1",
    coverage: "partial",
    note: "Identify fractions at the same point on a number line. Ask students to generate another equivalent label by subdividing each interval.",
  },
  "g5-u3-l6": {
    standard: "5.NF.B.4",
    coverage: "partial",
    note: "Multiply two proper fractions. Shade overlapping parts of a rectangle and connect the number of shaded cells to the product.",
  },
  "g5-u3-l11": {
    standard: "5.NF.B.7.a",
    coverage: "direct",
    note: "Share a unit fraction of a liter equally among several people. Ask for the amount each person receives.",
  },
  "g5-u3-l13": {
    standard: "5.NF.B.7.b",
    coverage: "direct",
    note: "Find how many containers holding a unit fraction of a liter fit into a whole number of liters. Ask for the number of containers.",
  },
  "g6-u1-l8": triangle,
  "g7-u3-l4": {
    standard: "7.G.B.4",
    coverage: "partial",
    note: "Find the circumference from the diameter or radius. For a semicircular boundary, ask which part of the circumference to use and which straight edges to add.",
  },
  "g8-u3-l10": {
    standard: "8.EE.B",
    coverage: "partial",
    note: "Calculate slope from two points. Have a partner reconstruct the line using one point and the slope.",
  },
  "algebra-1-u7-l16": {
    standard: "HSA-REI.B.4.b",
    coverage: "partial",
    note: "Substitute coefficients into the quadratic formula. Solve a second equation by factoring and compare the two methods.",
  },
  "geometry-u4-l2": {
    standard: "HSG-SRT.B.5",
    coverage: "partial",
    note: "Find a side of an isosceles right triangle. Ask students to draw the square and derive the diagonal's exact length before rounding.",
  },
  "algebra-2-u7-l7": {
    standard: "HSS-ID.A.4",
    coverage: "direct",
    note: "Estimate the proportion in a specified interval under a normal curve. Shade the region and interpret the probability in context.",
  },
  "algebra-1-supports-u5-l7": {
    standard: "8.EE.A.1",
    coverage: "direct",
    note: "Evaluate negative integer powers of nonzero bases. Use successive division to explain the reciprocal.",
  },
  "accelerated-6-u1-l7": triangle,
  "accelerated-7-u8-l9": {
    standard: "8.G.B.8",
    coverage: "partial",
    note: "Find distances between coordinate pairs with whole-number answers. Draw the horizontal and vertical legs and explain why their squares add to the squared distance.",
  },
  "g4-u1-l8": {
    standard: "4.OA.B.4",
    coverage: "partial",
    note: "Use factor pairs to plan rectangular regions. Ask which areas force the width to be one whole unit.",
  },
  "g4-u2-l17": {
    standard: "4.NF.A",
    coverage: "partial",
    note: "Locate each fraction on a number line, then compare the two positions using a common whole.",
  },
  "g4-u3-l20": {
    standard: "4.NF.B.4",
    coverage: "partial",
    note: "Practice operations on equal fractional parts. Ask students to diagram a design and check the combined length against the available space.",
  },
  "g4-u4-l23": {
    standard: "4.NBT.B.4",
    coverage: "partial",
    note: "Add and subtract multi-digit numbers. Round the operands first and use the estimate to check the result.",
  },
  "g4-u5-l18": {
    standard: "4.OA.A.2",
    coverage: "partial",
    note: "Compare two quantities by a whole-number factor. Before comparing measurements, rewrite them in the same unit.",
  },
  "g4-u6-l25": {
    standard: "4.OA.C.5",
    coverage: "partial",
    note: "Generate the next terms from a rule. Ask how the rule predicts the materials needed for a longer design.",
  },
  "g4-u7-l16": {
    standard: "4.G.A.1",
    coverage: "partial",
    note: "Identify angles and distinguish lines, rays and segments. Describe a figure precisely enough for a classmate to draw it.",
  },
  "g4-u9-l10": {
    standard: "4.OA.A.3",
    coverage: "partial",
    note: "Estimate with rounding or compatible numbers. Ask students to write a problem where an estimate settles the question.",
  },
  "g5-u1-l12": {
    standard: "5.MD.C.5",
    coverage: "partial",
    note: "Calculate volume from three lengths. Compare the product with the area of the base times the number of layers.",
  },
  "g5-u2-l17": {
    standard: "5.NF.B.4",
    coverage: "partial",
    note: "Practice equal groups of a fractional amount. Draw a rectangle with one fractional side to explain why multiplication gives its area.",
  },
  "g5-u3-l19": {
    standard: "5.NF.B.7",
    coverage: "partial",
    note: "Choose the operation from the situation. Contrast sharing a fraction equally with counting the unit fractions in a whole.",
  },
  "g5-u4-l9": {
    standard: "5.NBT.B.5",
    coverage: "partial",
    note: "Multiply multi-digit numbers. Name the unit of each factor and what the product counts.",
  },
  "g5-u4-l16": {
    standard: "5.NBT.B.6",
    coverage: "partial",
    note: "Find a quotient and remainder. Decide what to do with a partial group in the original situation.",
  },
  "g5-u4-l19": {
    standard: "5.NBT.B.5",
    coverage: "partial",
    note: "Multiply whole-number dimensions. Explain the square units and how approximating the boundary affects the answer.",
  },
  "g5-u4-l20": {
    standard: "5.NBT.B.6",
    coverage: "partial",
    note: "Estimate a product or quotient before computing it. Ask which result determines the number of shipments.",
  },
  "g5-u4-l21": {
    standard: "5.NBT.B.5",
    coverage: "partial",
    note: "Estimate and calculate with whole numbers. Use the class data to explain how the time period affects a projected total.",
  },
  "g5-u6-l6": {
    standard: "5.MD.A.1",
    coverage: "partial",
    note: "Practice converting units. For the liquid measurement task, combine quantities recorded in liters and milliliters after expressing them in one unit.",
  },
  "g5-u5-l26": {
    standard: "5.NBT.B.7",
    coverage: "partial",
    note: "Use hundredths to add or subtract decimals. Explain why two tenths multiplied by three tenths gives six hundredths.",
  },
  "g5-u6-l21": {
    standard: "5.MD.B.2",
    coverage: "partial",
    note: "Read fractional measures on a line plot. Ask students to plot their own data and calculate differences with a common denominator.",
  },
  "g5-u8-l14": {
    standard: "5.NF.B.3",
    coverage: "partial",
    note: "Write the sharing problem as a division expression and a fraction. Ask what the denominator counts.",
  },
  "g5-u8-l15": {
    standard: "5.NBT.B.5",
    coverage: "partial",
    note: "Compute a multi-digit product. Estimate first to check the size of the answer.",
  },
  "g5-u8-l16": {
    standard: "5.NBT.B.6",
    coverage: "partial",
    note: "Divide by a two-digit divisor. Ask students to multiply back to verify the quotient.",
  },
  "g5-u8-l17": {
    standard: "5.NF.A.1",
    coverage: "partial",
    note: "Add and subtract fractions with unlike denominators. Have students decide whether a proposed sum is reasonable before finding an exact answer.",
  },
  "g5-u8-l18": {
    standard: "5.MD.C.3",
    coverage: "partial",
    note: "Calculate volume from unit cubes. Have students sort solids and explain how a different arrangement can preserve the total volume.",
  },
  "g1-u1-l6": {
    standard: "1.OA.C.6",
    coverage: "partial",
    note: "Add and subtract within ten. At the center, explain a calculation with counters and compare two strategies.",
  },
  "g1-u3-l21": {
    standard: "1.OA.C.6",
    coverage: "partial",
    note: "Add two or three numbers. Choose a pair to combine first and write an equation showing all three addends.",
  },
  "g2-u1-l8": {
    standard: "2.MD.D.10",
    coverage: "partial",
    note: "Read totals and differences from a picture graph. Ask for a question the graph cannot answer.",
  },
  "geometry-u4-l9": {
    standard: "HSG-SRT.C.8",
    coverage: "partial",
    note: "Use inverse trigonometry to find an angle from two known sides. The practice set also includes problems asking for a side.",
  },
  "g1-u5-l14": {
    standard: "1.NBT.C.4",
    coverage: "partial",
    note: "Add two two-digit numbers using tens and ones. Ask where a new ten appears in the sum.",
  },
  "g2-u1-l6": {
    standard: "2.OA.B.2",
    coverage: "partial",
    note: "Practice sums and differences within twenty. Demonstrate the center routine and provide separate problems with sums up to fifty.",
  },
  "g3-u4-l22": {
    standard: "3.OA.A.3",
    coverage: "partial",
    note: "Use equal groups to distinguish the number of groups from the amount in each group. Draw a garden row for each group before combining steps.",
  },
  "g3-u7-l13": {
    standard: "3.MD.D.8",
    coverage: "partial",
    note: "Find the perimeter or a missing side. Ask how the boundary of a park changes when one side gets longer.",
  },
  "g3-u8-l13": {
    standard: "3.OA.A.1",
    coverage: "partial",
    note: "Find the total in equal groups. Draw the groups a different way, then ask a partner how they saw the same total.",
  },
  "g3-u8-l14": {
    standard: "3.MD.B.4",
    coverage: "partial",
    note: "Read a ruler in half and quarter inches. Ask for a reasonable estimate before measuring a classroom object.",
  },
  "gk-u1-l17": {
    standard: "K.CC",
    coverage: "partial",
    note: "Count the objects once each. Ask the class to count a cube sculpture again from a different side.",
  },
  "gk-u2-l22": {
    standard: "K.CC.C.6",
    coverage: "partial",
    note: "Compare two groups. Have students write each count and match it to the corresponding group.",
  },
  "gk-u3-l15": {
    standard: "K.G.B.6",
    coverage: "partial",
    note: "Combine small shapes to form a larger figure. Ask which pieces could be replaced while keeping its outline.",
  },
  "gk-u5-l15": {
    standard: "K.OA.A.1",
    coverage: "partial",
    note: "Match a picture with an addition or subtraction sentence. Ask students to tell the story in their own words.",
  },
  "gk-u6-l13": {
    standard: "K.NBT.A.1",
    coverage: "partial",
    note: "Count a full ten-frame and the extra ones. Write the matching equation.",
  },
  "g6-u1-l4": {
    standard: "6.G.A.1",
    coverage: "partial",
    note: "Compare ways to cut and rearrange a parallelogram. The practice set includes other polygons. Ask students to identify which cuts preserve the area.",
  },
  "g6-u1-l5": {
    standard: "6.G.A.1",
    coverage: "partial",
    note: "Identify pieces in a decomposed polygon. Mark the base and perpendicular height on a parallelogram, then rearrange its parts into a rectangle.",
  },
  "g6-u1-l6": {
    standard: "6.G.A.1",
    coverage: "partial",
    note: "Find the area of a polygon by decomposition. For a parallelogram, use the same area to work backwards for a missing base or height.",
  },
  "g6-u3-l1": {
    standard: "6.RP.A.2",
    coverage: "partial",
    note: "Find the rate per one unit. Ask when an equivalent rate per ten or per hundred would be easier to interpret.",
  },
  "g6-u3-l17": {
    standard: "6.RP.A",
    coverage: "partial",
    note: "Calculate a unit rate and a percentage. Decide which areas need paint, then use the rate to predict cost and time.",
  },
  "g6-u5-l15": {
    standard: "6.NS.B.3",
    coverage: "partial",
    note: "Calculate products of decimal lengths and review surface area from a net. Compare the result with a measured box and discuss precision.",
  },
  "g6-u9-l3": {
    standard: "6.NS.A",
    coverage: "partial",
    note: "Find equivalent fractions. Ask students to cut a rectangle into equal squares and match different ways of grouping those squares to the fractions.",
  },
  "g6-u9-l4": {
    standard: "6.RP.A.3.c",
    coverage: "partial",
    note: "Find a percentage of the votes. Compare the totals needed for a simple majority and a two-thirds majority.",
  },
  "g6-u9-l5": {
    standard: "6.RP.A.3",
    coverage: "partial",
    note: "Compare shares of a total. Decide how a winner could change if voters chose again between the two leading choices.",
  },
  "g7-u2-l1": {
    standard: "7.G.A.1",
    coverage: "partial",
    note: "Compare equivalent ratios in two representations. Explain how one scale factor changes every length in a drawing.",
  },
  "g7-u3-l1": {
    standard: "7.RP.A.2.a",
    coverage: "partial",
    note: "Recognize a proportional graph. Plot classroom measurements and decide how closely they follow a line through the origin.",
  },
  "g7-u8-l20": {
    standard: "7.SP.A.2",
    coverage: "partial",
    note: "Choose a sample and estimate a population proportion. Compare estimates from two random samples.",
  },
  "g7-u9-l10": {
    standard: "7.RP.A",
    coverage: "partial",
    note: "Calculate a percent difference relative to a chosen reference measurement. Have students explain which measurement serves as the denominator.",
  },
  "g8-u6-l11": {
    standard: "8.SP.A",
    coverage: "partial",
    note: "Describe association in a scatterplot and a two-way table. Explain why the data type changes the choice of display.",
  },
  "g8-u7-l16": {
    standard: "8.EE.A.3",
    coverage: "partial",
    note: "Compare two quantities written in scientific notation. Explain whether the powers of ten alone settle the comparison.",
  },
  "g8-u8-l16": {
    standard: "8.G.B.7",
    coverage: "partial",
    note: "Find the diagonal or a missing side of a rectangular display. Ask why two screens with equal diagonals can have different widths.",
  },
  "algebra-1-u3-l10": {
    standard: "HSS-ID.B.6",
    coverage: "partial",
    note: "Predict from a fitted line, calculate a residual and interpret the correlation. Collect a second data set to test the model.",
  },
  "algebra-2-u2-l1": {
    standard: "HSF-IF.B.4",
    coverage: "partial",
    note: "Interpret a polynomial graph for a modeled quantity. Build the expression for a box by multiplying its three variable dimensions.",
  },
  "algebra-2-u2-l16": {
    standard: "HSA-CED.A.2",
    coverage: "partial",
    note: "Practice interpreting a rational model in context. To model a cylinder, use the fixed volume to express height in terms of radius before writing surface area.",
  },
  "algebra-2-u5-l1": {
    standard: "HSF-BF.B.3",
    coverage: "partial",
    note: "Connect graph transformations to changes in a rule. Ask how a translation or scale factor could improve the fit to a data set.",
  },
  "algebra-2-u7-l5": {
    standard: "HSS-ID.A.2",
    coverage: "partial",
    note: "Decide whether a normal model is plausible from the shape of a distribution. Practice also includes quantitative uses of the empirical rule.",
  },
  "algebra-2-u7-l6": {
    standard: "HSS-ID.A.1",
    coverage: "partial",
    note: "Estimate the share within one or two standard deviations. Connect area in a histogram to the corresponding area on a normal curve.",
  },
  "algebra-2-u7-l16": {
    standard: "HSS-IC.B.5",
    coverage: "partial",
    note: "Interpret results from shuffled group assignments. Have students collect two sets of observations and construct the randomization distribution.",
  },
  "algebra-1-supports-u1-l3": {
    standard: "HSS-ID.A.1",
    coverage: "partial",
    note: "Choose an appropriate display. Explain what feature of the data the display should make easy to see.",
  },
  "algebra-1-supports-u5-l11": {
    standard: "HSF-LE.A.1",
    coverage: "partial",
    note: "Compare ratios and differences between successive outputs at equally spaced inputs. Choose a linear or exponential model and justify it.",
  },
  "algebra-1-supports-u5-l15": {
    standard: "7.RP.A.3",
    coverage: "partial",
    note: "Apply the second percentage change to the updated value. Compare with the result of applying both changes to the starting value.",
  },
  "geometry-u1-l9": {
    standard: "HSG-CO.D.12",
    coverage: "partial",
    note: "Justify the steps for constructing a perpendicular bisector. Ask why points on the line are equally far from the two endpoints.",
  },
  "algebra-1-supports-u6-l7": {
    standard: "HSF-IF.B.5",
    coverage: "partial",
    note: "Decide which input values make sense. Interpret a point using the units in the story.",
  },
};

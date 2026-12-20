# Lesson practice preview for grades 4 and 5

This independent AMP guide uses lesson numbers from the original 2015 Eureka Math sequence. Editions can differ. Check that the skill and paper question match the work your class is doing.

## Open the preview

A standard build omits the guide route, its data and the link on Scope and Sequence. To enable the preview from the AMP directory, install the usual dependencies and start Vite with the build flag.

```sh
VITE_AMP_LESSON_GUIDE=1 npm run dev
```

Open [grade 5, module 3, lesson 3](http://127.0.0.1:4310/schools/lesson-practice/5-3-3). Use the flag for local preview only. The enabled bundle exceeds the release limit for entry JavaScript. Leave the flag unset for standard builds.

## Use the guide

Choose a grade, module and lesson. **Target skill** in the planning CSV means the activity practices the named operation or concept directly. **Partial** means the teacher has a specific additional step, such as modeling the operation or connecting a number sentence to a story. Both categories cover one skill within the lesson. Some consecutive lessons share a suggestion.

Copy the lesson link to share a check and a review. A student with school practice access can open the link in their signed-in tab, then practice either the target or the review. The shared address includes only the lesson number, grade and module. It creates no class assignment. A visitor can open AMP’s public skill lessons without signing in. A link copied from a local preview needs that same server.

## Sources and checks

The [grade 4](https://www.onlinemathlearning.com/common-core-math-worksheets-grade4.html) and [grade 5](https://www.onlinemathlearning.com/common-core-math-worksheets-grade5.html) Common Core indexes from Online Math Learning independently list the 153 and 149 lesson numbers. AMP supplies the topic labels, practice selections, review suggestions, paper questions and reasoning. This is an independent teaching resource. The publisher has not reviewed or endorsed the mappings.

The catalog test checks both activities, the open skill page and the practice address for every lesson. The browser checks use a synthetic school session.

```sh
node --import tsx --test tests/lesson-guide.test.ts
for flag in 0 1; do
  VITE_AMP_LESSON_GUIDE=$flag npm run check:document-routes
  VITE_AMP_LESSON_GUIDE=$flag npm run test:school-student-ui -- --guide-only
done
```

For a class-wide focus across new mixed practice, see [Curriculum-guided mixed practice](curriculum-alignment.md).

import type { ContentFamily } from "./registry/types";
import {
  interestGrade8Lessons,
  interestGrade8Methods,
  interestGrade8Principles,
} from "../content/interest-grade-eight-lessons";

export const family = {
  id: "interest-grade-eight",
  lessons: interestGrade8Lessons,
  methods: interestGrade8Methods,
  principles: interestGrade8Principles,
  facetMappings: [
    {
      templateId: "interest-compare-years-grade-8",
      facetId: "percent-change.core",
      extent: "partial",
    },
  ],
  archetypeLinks: {
    "interest-compare-years": ["finance.simple-interest"],
    "interest-compare-years-grade-8": ["finance.simple-interest"],
  },
} satisfies ContentFamily;

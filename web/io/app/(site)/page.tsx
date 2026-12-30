"use client";

import { FC } from "react";
import { Hero } from "@/components/Hero";
import { AboutSection } from "@/components/AboutSection";
import WhySection from "@/components/WhySection";
import FeaturedApps from "@/components/FeaturedApp";
import FeaturedBooks from "@/components/FeaturedBooks";
import YouTubeSection from "@/components/YouTubeSection";
import Features from "@/components/Features";
import DynawallaGames from "@/components/DynawallaGames";
import BuildSection from "@/components/BuildSection";
import FromCorpora from "@/components/FromCorpora";
import SiteHeader from "@/components/SiteHeader";

const HomePage: FC = () => {
  return (
    <>
      <SiteHeader />
      <Hero />
      <AboutSection />
      <WhySection />
      <FeaturedApps />
      <DynawallaGames />
      <FeaturedBooks />
      <YouTubeSection />
      <Features />
      <BuildSection />
      <FromCorpora />
    </>
  );
};

export default HomePage;

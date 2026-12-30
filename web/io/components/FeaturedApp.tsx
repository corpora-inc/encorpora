"use client";
import Link from "next/link";
import { motion } from "framer-motion";
import { Download } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
  DropdownMenuItem,
} from "@/components/ui/dropdown-menu";
import { Button } from "@/components/ui/button";
import { APPS_INFO } from "@/lib/appsInfo";
import { withBasePath } from "@/lib/basePath";
import packs from "@/data/corpan-packs.json";

// Every pack the public packs page lists, from the same registry
// (web/data/packs.json through web/scripts/generate-corpan-packs.js).
const PACK_TYPES: Record<string, string> = {
  game: "Game",
  reader: "Reader",
  tutomaton: "Tutor",
  social: "Social",
  core: "Built in",
};

const FeaturedApps = () => {
  return (
    <section
      id="apps"
      className="mt-2 sm:mt-6 px-2 sm:px-6 lg:px-8 bg-white relative overflow-hidden scroll-mt-24"
    >
      <div className="max-w-6xl mx-auto relative z-10">
        <div className="text-center mb-16">
          <span className="block h-px w-16 bg-gradient-to-r from-transparent via-black to-transparent mx-auto mt-6 mb-24 opacity-30" />
          <motion.h2
            className="text-3xl sm:text-4xl lg:text-5xl font-bold mb-6 tracking-tight"
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.5 }}
          >
            Our Apps
          </motion.h2>
          <motion.p
            className="text-gray-600 max-w-2xl mx-auto text-lg"
            initial={{ opacity: 0 }}
            whileInView={{ opacity: 1 }}
            viewport={{ once: true }}
            transition={{ duration: 0.5, delay: 0.2 }}
          >
            Offline-first tools designed to eliminate distractions and respect
            your time.
          </motion.p>
        </div>

        <motion.div
          className="grid grid-cols-1 md:grid-cols-2 gap-6 lg:gap-8 max-w-3xl mx-auto"
          initial={{ opacity: 0 }}
          whileInView={{ opacity: 1 }}
          viewport={{ once: true }}
          transition={{ duration: 0.5, delay: 0.3 }}
        >
          {APPS_INFO.map((app, index) => {
            const iconSrc = app.icon ? withBasePath(app.icon) : "";

            return (
              <motion.div
                key={app.id}
                initial={{ opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ duration: 0.4, delay: 0.1 * index }}
                className="bg-white border border-gray-100 rounded-xl overflow-hidden shadow-sm hover:shadow-md transition-shadow duration-300 relative z-10"
              >
                <div className="absolute top-0 left-0 w-3 h-3 border-t border-l border-black opacity-5"></div>
                <div className="absolute top-0 right-0 w-3 h-3 border-t border-r border-black opacity-5"></div>
                <div className="absolute bottom-0 left-0 w-3 h-3 border-b border-l border-black opacity-5"></div>
                <div className="absolute bottom-0 right-0 w-3 h-3 border-b border-r border-black opacity-5"></div>

                <div className="p-6">
                  <div className="flex items-center gap-4 mb-5">
                    <div className="w-12 h-12 rounded-lg bg-gray-50 flex items-center justify-center overflow-hidden">
                      {iconSrc ? (
                        <img
                          src={iconSrc}
                          alt={`${app.title} icon`}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <div className="w-full h-full bg-gray-100 flex items-center justify-center">
                          <span className="text-xl font-bold text-gray-800">
                            {app.title.charAt(0)}
                          </span>
                        </div>
                      )}
                    </div>
                    <div>
                      <h3 className="text-xl font-bold">{app.title}</h3>
                      {app.landingUrl && (
                        <Link
                          href={withBasePath(app.landingUrl)}
                          className="text-sm text-gray-500 hover:text-black transition-colors"
                        >
                          Learn more &rarr;
                        </Link>
                      )}
                    </div>
                  </div>

                  <p className="text-gray-600 mb-4 text-sm leading-relaxed">
                    {app.description}
                  </p>

                  {/* A platform that is on the way but not yet listed. Said
                      here rather than as a dead entry in the Install menu,
                      which would offer a link that goes nowhere.

                      Not `uppercase`: that renders "iOS coming soon" as
                      "IOS COMING SOON". */}
                  {app.status && (
                    <p className="mb-4 text-xs tracking-widest text-gray-500">
                      {app.status}
                    </p>
                  )}

                  {app.action && app.platforms.length === 1 ? (
                    <Button
                      asChild
                      className="w-full bg-black hover:bg-gray-800 text-white font-medium rounded-lg"
                    >
                      <a
                        href={app.platforms[0].link}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        <span className="w-5 h-5 mr-2 flex items-center justify-center">
                          {app.platforms[0].icon}
                        </span>
                        <span>{app.action}</span>
                      </a>
                    </Button>
                  ) : app.platforms.length === 0 ? (
                    <Button
                      disabled
                      className="w-full bg-gray-200 text-gray-500 font-medium rounded-lg cursor-not-allowed"
                    >
                      iOS Coming Soon
                    </Button>
                  ) : (
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button className="w-full bg-black hover:bg-gray-800 text-white font-medium rounded-lg">
                          <Download className="h-4 w-4 mr-2" />
                          <span>Install</span>
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent className="!w-full min-w-[200px] bg-white border border-gray-100 shadow-lg rounded-lg">
                        {app.platforms.map((platform, idx) => {
                          const platformHref = withBasePath(platform.link);
                          const isInternal = platformHref.startsWith("/");

                          return (
                            <DropdownMenuItem
                              key={idx}
                              asChild
                              className="px-4 py-2.5 hover:bg-gray-50 cursor-pointer"
                            >
                              <a
                                href={platformHref}
                                target={isInternal ? "_self" : "_blank"}
                                rel={
                                  isInternal
                                    ? undefined
                                    : "noopener noreferrer"
                                }
                                className="flex items-center gap-3 w-full"
                              >
                                <div className="w-5 h-5 flex items-center justify-center">
                                  {platform.icon}
                                </div>
                                <span className="font-medium">
                                  {platform.name}
                                </span>
                              </a>
                            </DropdownMenuItem>
                          );
                        })}
                      </DropdownMenuContent>
                    </DropdownMenu>
                  )}
                </div>
              </motion.div>
            );
          })}
        </motion.div>

        {/* Corpan Packs */}
        <div id="packs" className="mt-20 text-center scroll-mt-24">
          <motion.h3
            className="text-2xl sm:text-3xl font-bold mb-3 tracking-tight"
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.5 }}
          >
            Corpán Packs
          </motion.h3>
          <motion.p
            className="text-gray-600 max-w-xl mx-auto text-base mb-10"
            initial={{ opacity: 0 }}
            whileInView={{ opacity: 1 }}
            viewport={{ once: true }}
            transition={{ duration: 0.5, delay: 0.2 }}
          >
            Games, readers, a tutor and more that run inside Corpán. Packs
            marked Preview show in the app with developer mode on.
          </motion.p>
        </div>

        <motion.div
          className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6 max-w-4xl mx-auto"
          initial={{ opacity: 0 }}
          whileInView={{ opacity: 1 }}
          viewport={{ once: true }}
          transition={{ duration: 0.5, delay: 0.3 }}
        >
          {packs.map((pack, index) => (
            <motion.div
              key={pack.id}
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.4, delay: 0.05 * (index % 3) }}
              className="bg-white border border-gray-100 rounded-xl overflow-hidden shadow-sm hover:shadow-md transition-shadow duration-300 flex flex-col"
            >
              <div className="p-6 flex flex-col flex-1">
                <div className="flex items-center gap-4 mb-4">
                  <div className="w-12 h-12 shrink-0 rounded-lg bg-gray-50 flex items-center justify-center overflow-hidden">
                    <img
                      src={withBasePath(pack.avatarUrl)}
                      alt=""
                      loading="lazy"
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div>
                    <h4 className="text-lg font-bold">{pack.name}</h4>
                    <div className="flex items-center gap-2 mt-0.5">
                      <span className="text-xs text-gray-500 uppercase tracking-wider font-medium">
                        {PACK_TYPES[pack.packType] ?? "Pack"}
                      </span>
                      {pack.channel === "preview" && (
                        <>
                          <span className="text-xs text-gray-300">·</span>
                          <span className="text-xs text-gray-500 uppercase tracking-wider font-medium">
                            Preview
                          </span>
                        </>
                      )}
                      {pack.status === "prototype" && (
                        <>
                          <span className="text-xs text-gray-300">·</span>
                          <span className="text-xs text-gray-500 uppercase tracking-wider font-medium">
                            Prototype
                          </span>
                        </>
                      )}
                    </div>
                  </div>
                </div>
                <p className="text-gray-600 mb-5 text-sm leading-relaxed flex-1">
                  {pack.tagline}
                </p>
                <Button
                  asChild
                  variant="outline"
                  className="w-full font-medium rounded-lg"
                >
                  <a href={withBasePath(pack.landingUrl)}>
                    {pack.channel === "preview" ? "See it" : "Try it"} &rarr;
                  </a>
                </Button>
              </div>
            </motion.div>
          ))}
        </motion.div>

        <p className="mt-10 text-center">
          <a
            href={withBasePath("/corpan/packs/")}
            className="inline-block py-3 text-sm font-semibold text-gray-500 hover:text-black transition"
          >
            All packs, with downloads <span className="ml-2">&rarr;</span>
          </a>
        </p>

        <motion.div
          className="h-px w-24 bg-gradient-to-r from-transparent via-black to-transparent mx-auto mt-16 opacity-20"
          initial={{ scaleX: 0, opacity: 0 }}
          whileInView={{ scaleX: 1, opacity: 0.2 }}
          viewport={{ once: true }}
          transition={{ duration: 0.8, delay: 0.3 }}
        />
      </div>
    </section>
  );
};

export default FeaturedApps;

import { Mail, MessageCircle, Phone } from "lucide-react";
import { useQuery } from "convex/react";
import { api } from "../../convex/_generated/api";
import heroFallback from "../assets/hero.png";
import { LinkedinIcon } from "./icons/LinkedinIcon";

export function HeroSection() {
    const heroImageUrl = useQuery(api.siteSettings.getHomepageHeroImage, {});

    return (
        <section className="py-16 md:py-20">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-10 md:gap-16 items-start">
                {/* left side - photo */}
                <div>
                    <div className="relative overflow-hidden rounded-xl shadow-sm">
                        <img
                        className="w-full object-cover aspect-[4/5]"
                        src={heroImageUrl ?? heroFallback}
                        alt="Founders" />

                        {/* layer 2: the fade */}
                        <div className="absolute inset-x-0 bottom-0 h-1/3 bg-gradient-to-t from-white/70 via-white/40 to-transparent" />

                        {/* layer 3: the thick line */}
                        <div className="absolute inset-x-3 bottom-4 h-4 rounded-[4px] bg-white shadow-sm" />
                    </div>


                    <div className="mt-4">
                        <h3 className="font-medium text-[17px]">Asiimire Patricia & Kahunde Audrey</h3>
                        <p className="text-sm text-muted-foreground mt-0.5">Founders of The Pearl Compass</p>
                    </div>
                </div>


                {/* Right side - Content */}
                <div className="pt-1">
                    <div className="flex items-center gap-3 mb-5">
                        <span className="text-[11px] font-medium tracking-[0.15em] text-muted-foreground uppercase">
                            About the publication
                        </span>
                        <div className="flex-1 max-w-20 h-px bg-border" />
                    </div>

                    <h2 className="text-3xl md:text-4xl font-serif font-medium leading-snug mb-3">
                        Welcome to The Pearl Compass
                    </h2>

                    <p className="mb-6 font-serif text-lg italic text-muted-foreground">
                        Navigating Uganda’s paths, people, and possibilities.
                    </p>

                    <p className="mb-5 leading-relaxed text-[#44403c]">
                        Whether you are touching down at Entebbe to close a deal, launching a new venture in Kampala, or setting out to explore the misty trails of Bwindi, navigating a new country takes more than a map. It takes context.
                    </p>

                    <p className="mb-6 leading-relaxed text-[#44403c]">
                        <strong>The Pearl Compass</strong> is your insider guide to understanding Uganda—beyond the standard tourist brochures and surface-level business briefs. Written by <strong>Asiimire Patricia</strong> and <strong>Kahunde Audrey</strong>, this publication explores the true pulse of the Pearl of Africa: the practical paths to get things done, the pathos and human stories that shape our culture, and the hidden opportunities waiting to be discovered.
                    </p>

                    <h3 className="mb-3 font-serif text-xl font-medium text-foreground">
                        What You’ll Find Here
                    </h3>
                    <ul className="mb-6 space-y-3 pl-5 leading-relaxed text-[#44403c] marker:text-primary">
                        <li>
                            <strong>The Free Dispatch:</strong> Curated stories, cultural etiquette, travel gems, and everyday observations to help you move through Uganda with confidence and respect.
                        </li>
                        <li>
                            <strong>The Insider Tier (Paid):</strong> Deep-dive market insights, step-by-step relocation and business navigation guides, vetted local connections, and unfiltered commentary for investors, expats, and serious travelers.
                        </li>
                    </ul>

                    <p className="leading-relaxed text-[#44403c]">
                        Uganda is a country of warmth, hustle, and nuance. Join Patricia and Audrey as we chart the terrain—one story, one street, and one insight at a time.
                    </p>

                    {/* Contact info */}
                    <div className="mt-10 pt-6 border-t border-border" >
                        {/* label with hairline - same pattern as Authorial focus */}
                        <div className="flex items-center gap-3 mb-5">
                            <span className="text-[11px] font-medium tracking-[0.15em] text-muted-foreground uppercase">Direct Inquiries & Corroboration</span>
                            
                            </div>

                        {/* contact row: email, phone, whatsapp */}
                        <div className="flex flex-col sm:flex-row sm:items-center gap-3 sm:gap-8 text-sm text-[#44403c]">
                            <a href="mailto:aiimirepatricia26@gmail.com" className="flex items-center gap-2.5 hover:text-[#1c1917] transition-colors">
                                <Mail aria-hidden="true" className="size-4 text-muted-foreground" />
                                <span>asiimirepatricia26@gmail.com</span>
                                </a>
                            <a href="tel:+256758969973" className="flex items-center gap-2.5 hover:text-[#1c1917] transition-colors" >
                                <Phone aria-hidden="true" className="size-4 text-muted-foreground" />
                                <span>+256758969973</span>
                            </a>
                            <a href="#" className="flex items-center gap-2.5 hover:text-[#1c1917] transition-colors" >
                                <MessageCircle aria-hidden="true" className="size-4 text-muted-foreground" />
                                <span>WhatsApp</span>
                            </a>
                        </div>

                        {/* social media row */}
                        <div className="flex items-center gap-6 mt-5 text-sm text-[#78716c]">
                            <a href="https://www.linkedin.com/in/patricia-asiimire-38b936236/" className="flex items-center gap-2.5 hover:text-[#1c1917] transition-colors" >
                                <LinkedinIcon aria-hidden="true" className="size-3.5" />
                                <span>LinkedIn</span>
                            </a>
                        </div>
                    </div>
                </div>

            </div>
        </section>
    );
}

export default HeroSection;
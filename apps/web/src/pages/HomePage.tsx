import { Link } from "react-router-dom";
import { Compass, Route, Wallet, Share2, ArrowRight, CheckCircle2 } from "lucide-react";
import { Navbar } from "../components/layout/Navbar";
import { useAuthStore } from "../store/auth.store";

interface ServiceItem {
  title: string;
  description: string;
  image: string;
  imageAlt: string;
  tag: string;
  highlights: string[];
  icon: React.ReactNode;
}

const CORE_SERVICES: ServiceItem[] = [
  {
    title: "Collaborative Route & Stop Builder",
    description:
      "Structure multi-city itineraries with drag-and-drop stop ordering, date ranges, accommodation notes, and a deterministic offline itinerary generator.",
    image: "/images/service-itinerary.svg",
    imageAlt: "Multi-city route builder showing connected destination stops",
    tag: "Itinerary Engine",
    highlights: ["Drag & drop stop reordering", "Timeline & calendar views", "Rule-based trip generator"],
    icon: <Route size={18} />,
  },
  {
    title: "Smart Budget & Packing Tracker",
    description:
      "Track stay, transport, meal, and activity spend against your trip budget cap while managing categorized packing checklists with live completion progress.",
    image: "/images/service-budget.svg",
    imageAlt: "Budget breakdown bar chart and categorized packing checklist",
    tag: "Budget & Prep",
    highlights: ["Per-stop cost breakdown", "Multi-currency trip caps", "Categorized packing lists"],
    icon: <Wallet size={18} />,
  },
  {
    title: "Curated City & Activity Explorer",
    description:
      "Browse global destinations by country or keyword, inspect activity durations and estimated costs, and add any city straight into an active trip.",
    image: "/images/service-explore.svg",
    imageAlt: "Curated city explorer cards and activity filter preview",
    tag: "Discovery",
    highlights: ["Country & keyword search", "Category-filtered activities", "One-click Add to Trip"],
    icon: <Compass size={18} />,
  },
  {
    title: "Public Trip Cloning & Admin Analytics",
    description:
      "Publish any itinerary to a shareable public link so fellow travelers can preview and clone your route, backed by platform-wide engagement analytics.",
    image: "/images/service-sharing.svg",
    imageAlt: "Public trip sharing link and community clone analytics chart",
    tag: "Share & Insights",
    highlights: ["Shareable /p/slug links", "1-click itinerary cloning", "View & clone analytics"],
    icon: <Share2 size={18} />,
  },
];

const WORKFLOW_STEPS = [
  {
    step: "01",
    title: "Create a Trip",
    detail: "Set your travel window, target currency, and overall budget ceiling in seconds.",
  },
  {
    step: "02",
    title: "Explore & Add Stops",
    detail: "Pick cities from the Curated Explorer or generate a multi-stop draft automatically.",
  },
  {
    step: "03",
    title: "Track & Share",
    detail: "Balance costs, check off your packing list, and publish a clonable public link.",
  },
];

export function HomePage() {
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);

  return (
    <div className="home-page">
      <Navbar />

      <main className="home-main">
        {/* Hero */}
        <section className="home-hero">
          <div className="home-hero-content">
            <span className="home-eyebrow">Personalized Travel Planning</span>
            <h1 className="home-hero-title">
              Plan multi-city journeys with total clarity.
            </h1>
            <p className="home-hero-desc">
              Traveloop brings route building, day-by-day stop scheduling, real-time
              budget and packing tracking, curated city discovery, and one-click public
              itinerary cloning into one focused workspace.
            </p>

            <div className="home-cta-group">
              {isAuthenticated ? (
                <>
                  <Link to="/dashboard" className="btn btn-primary home-cta-btn">
                    Open Dashboard <ArrowRight size={16} />
                  </Link>
                  <Link to="/explore" className="btn btn-secondary home-cta-btn">
                    Explore Cities
                  </Link>
                </>
              ) : (
                <>
                  <Link to="/signup" className="btn btn-primary home-cta-btn">
                    Create Free Account <ArrowRight size={16} />
                  </Link>
                  <Link to="/login" className="btn btn-secondary home-cta-btn">
                    Sign In
                  </Link>
                  <Link to="/explore" className="btn btn-ghost home-cta-btn">
                    Explore Cities
                  </Link>
                </>
              )}
            </div>

            <div className="home-hero-proof">
              <span>Multi-stop routes</span>
              <span className="home-dot" aria-hidden="true" />
              <span>Real-time budgets</span>
              <span className="home-dot" aria-hidden="true" />
              <span>Public trip cloning</span>
            </div>
          </div>

          <div className="home-hero-visual">
            <img
              src="/images/travel-hero.svg"
              alt="Traveloop multi-city route, budget tracker, and public itinerary preview"
              className="home-hero-img"
            />
          </div>
        </section>

        {/* How Traveloop works */}
        <section className="home-workflow" aria-label="How Traveloop works">
          {WORKFLOW_STEPS.map((item) => (
            <div key={item.step} className="home-workflow-card">
              <span className="home-workflow-step">{item.step}</span>
              <h2 className="home-workflow-title">{item.title}</h2>
              <p className="home-workflow-desc">{item.detail}</p>
            </div>
          ))}
        </section>

        {/* 4 Core Services */}
        <section className="home-services" aria-labelledby="home-services-heading">
          <div className="home-section-header">
            <span className="home-eyebrow">Core Services</span>
            <h2 id="home-services-heading" className="home-section-title">
              Everything you need from first idea to boarding pass
            </h2>
            <p className="home-section-subtitle">
              Built for travelers who want structured routes, clear spend visibility,
              and effortless sharing without juggling spreadsheets.
            </p>
          </div>

          <div className="home-services-grid">
            {CORE_SERVICES.map((service) => (
              <article key={service.title} className="home-service-card">
                <div className="home-service-media">
                  <img
                    src={service.image}
                    alt={service.imageAlt}
                    className="home-service-img"
                    loading="lazy"
                  />
                  <span className="home-service-tag">
                    {service.icon}
                    {service.tag}
                  </span>
                </div>
                <div className="home-service-body">
                  <h3 className="home-service-title">{service.title}</h3>
                  <p className="home-service-desc">{service.description}</p>
                  <ul className="home-service-list">
                    {service.highlights.map((point) => (
                      <li key={point} className="home-service-list-item">
                        <CheckCircle2 size={15} className="home-check-icon" />
                        <span>{point}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </article>
            ))}
          </div>
        </section>

        {/* Bottom CTA */}
        <section className="home-cta-band">
          <div className="home-cta-band-copy">
            <h2 className="home-cta-band-title">Ready to map out your next trip?</h2>
            <p className="home-cta-band-desc">
              Start with a blank route, explore curated destinations, or jump straight
              into your workspace.
            </p>
          </div>
          <div className="home-cta-group">
            {isAuthenticated ? (
              <>
                <Link to="/dashboard" className="btn btn-primary home-cta-btn">
                  Open Dashboard <ArrowRight size={16} />
                </Link>
                <Link to="/explore" className="btn btn-secondary home-cta-btn">
                  Explore Cities
                </Link>
              </>
            ) : (
              <>
                <Link to="/signup" className="btn btn-primary home-cta-btn">
                  Create Free Account <ArrowRight size={16} />
                </Link>
                <Link to="/login" className="btn btn-secondary home-cta-btn">
                  Sign In
                </Link>
              </>
            )}
          </div>
        </section>
      </main>
    </div>
  );
}

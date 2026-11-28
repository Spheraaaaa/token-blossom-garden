import { ArrowRight } from "lucide-react";
import { Link } from "react-router-dom";

const steps = [
  {
    title: "Create an account",
    description: "Sign up with an email address and a password, then set up your profile.",
    link: { to: "/register", label: "Sign up" },
  },
  {
    title: "Fund your wallet",
    description:
      "Add funds on the Deposit page, then confirm the transfer with its transaction hash.",
    link: { to: "/deposit", label: "Deposit page" },
  },
  {
    title: "Pick a piece",
    description:
      "Buy a freshly listed item from one of the Ethereum collections trading today, at its listed price, from your balance.",
    link: { to: "/marketplace", label: "Marketplace" },
  },
  {
    title: "Sell or take an offer",
    description: "List what you own at your own price, and accept or decline the offers that come in.",
    link: { to: "/profile", label: "Your profile" },
  },
];

export const HowItWorksSection = () => {
  return (
    <div className="container mx-auto px-4 py-20 sm:px-6 md:py-28">
      <div className="flex flex-col gap-6 md:flex-row md:items-end md:justify-between">
        <div className="max-w-xl">
          <h2 className="font-display text-3xl font-bold text-foreground md:text-5xl">
            From sign-up to first trade
          </h2>
          <p className="mt-4 text-lg text-muted-foreground">Four steps from a new account to a piece of your own.</p>
        </div>
        <Link
          to="/register"
          className="btn-brand group inline-flex w-fit items-center gap-2 rounded-full px-6 py-3 text-sm font-semibold"
        >
          Create an account
          <ArrowRight
            className="h-4 w-4 transition-transform duration-300 group-hover:translate-x-0.5"
            aria-hidden="true"
          />
        </Link>
      </div>

      {/* One line runs through the four steps: each stands on it at its own mark */}
      <ol className="mt-16 grid grid-cols-1 gap-y-12 sm:grid-cols-2 lg:grid-cols-4">
        {steps.map((step, index) => (
          <li key={step.title} className="relative border-t border-border pr-8 pt-8">
            <span aria-hidden="true" className="absolute -top-[5px] left-0 h-[9px] w-[9px] rounded-full bg-primary" />
            <span className="font-display text-5xl font-semibold tabular-nums leading-none text-foreground/45">
              {index + 1}
            </span>
            <h3 className="mt-5 text-xl font-semibold text-foreground">{step.title}</h3>
            <p className="mt-2 max-w-xs leading-relaxed text-muted-foreground">{step.description}</p>
            <Link
              to={step.link.to}
              className="group mt-4 inline-flex items-center gap-1.5 text-sm font-semibold text-primary underline-offset-4 hover:underline"
            >
              {step.link.label}
              <ArrowRight
                className="h-3.5 w-3.5 transition-transform duration-300 group-hover:translate-x-0.5"
                aria-hidden="true"
              />
            </Link>
          </li>
        ))}
      </ol>
    </div>
  );
};

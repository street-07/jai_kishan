import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Award,
  CheckCircle2,
  CreditCard,
  LogIn,
  MapPin,
  Phone,
  Play,
  Repeat,
  Send,
  Settings,
  ShieldCheck,
  Wrench,
} from 'lucide-react';
import { apiFetch } from '../api';
import { VideoModal } from '../components/VideoModal';

const PRODUCTS = [
  {
    name: 'John Deere 5050D (4WD / 2WD)',
    hp: '50 HP · 3 Cylinder',
    highlight: 'Most Popular',
    desc: 'High torque, dual clutch & planetary gear drive — built for rotavator, cultivator & heavy haulage.',
    price: 'Starting ₹7.85 Lakh*',
  },
  {
    name: 'John Deere 5310 GearPro',
    hp: '55 HP · Turbocharged',
    highlight: 'Heavy Duty',
    desc: '12F + 4R Collarshift gearbox with power steering & oil-immersed disc brakes for multi-crop farming.',
    price: 'Starting ₹9.40 Lakh*',
  },
  {
    name: 'John Deere 5045D PowerPro',
    hp: '46 HP · Fuel Saver',
    highlight: 'Best Mileage',
    desc: 'Ideal for medium-scale farmers seeking smooth hydraulics, low maintenance & top resale value.',
    price: 'Starting ₹7.20 Lakh*',
  },
  {
    name: 'Mahindra 575 / Swaraj 744 FE',
    hp: '47–48 HP · Multi-Brand',
    highlight: 'Exchange Ready',
    desc: 'Verified used & multi-brand tractors available with full RC, warranty support & easy loan.',
    price: 'Starting ₹6.90 Lakh*',
  },
];

const SERVICES = [
  {
    icon: Wrench,
    title: 'Authorized Workshop & Express Service',
    desc: 'Trained mechanics, doorstep field service van, genuine OEM spare parts & transparent job-card billing.',
  },
  {
    icon: CreditCard,
    title: 'Instant Tractor Finance & MISP Insurance',
    desc: 'Tie-ups with Mahindra Finance, HDFC, SBI Agri & IRDAI-compliant insurance with zero hidden charges.',
  },
  {
    icon: Repeat,
    title: 'Old Tractor Exchange & Fair Valuation',
    desc: 'Instant valuation of your old tractor — amount directly deducted from your new tractor purchase.',
  },
  {
    icon: Settings,
    title: '3-Branch Genuine Spare Parts Network',
    desc: '100% genuine oils, filters, clutches, batteries & implements stocked across Main HQ, Branch 1 & Branch 2.',
  },
];

export function PortalLanding() {
  const [videoOpen, setVideoOpen] = useState(false);
  const [form, setForm] = useState({
    name: '',
    phone: '',
    place: '',
    model: 'John Deere 5050D (4WD / 2WD)',
    message: '',
  });
  const [submitting, setSubmitting] = useState(false);
  const [submittedMsg, setSubmittedMsg] = useState('');
  const [submitErr, setSubmitErr] = useState('');

  const jumpToContact = (modelName) => {
    if (modelName) setForm((prev) => ({ ...prev, model: modelName }));
    const el = document.getElementById('contact');
    if (el) el.scrollIntoView({ behavior: 'smooth' });
  };

  const handleInquirySubmit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    setSubmittedMsg('');
    setSubmitErr('');
    try {
      await apiFetch('/api/public/inquiries', { method: 'POST', body: form });
      setSubmittedMsg('Dhanyavaad! Aapki Demo / Inquiry Jai Kishan Trader ke Admin, Manager aur Accountant ke Notification me bhej di gayi hai. Jaldi call aayega!');
      setForm({ name: '', phone: '', place: '', model: 'John Deere 5050D (4WD / 2WD)', message: '' });
    } catch (err) {
      setSubmitErr(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-950 text-white scroll-smooth">
      {/* Sticky Top Navbar */}
      <header className="sticky top-0 z-40 border-b border-emerald-900/50 bg-slate-950/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3 sm:px-6">
          <Link to="/" className="flex items-center gap-3 group">
            <img
              src="/images/logo.png"
              alt="Jai Kishan Trader Logo"
              className="h-11 w-11 rounded-xl border border-yellow-400/40 object-cover shadow-lg group-hover:scale-105 transition"
            />
            <div>
              <h1 className="text-lg font-extrabold tracking-tight text-white">
                Jai Kishan <span className="text-yellow-400">Trader</span>
              </h1>
              <p className="text-[10px] font-semibold uppercase tracking-wider text-emerald-300">
                Authorized John Deere & Tractor Showroom
              </p>
            </div>
          </Link>

          <nav className="hidden items-center gap-7 text-xs font-semibold text-slate-300 md:flex">
            <a href="#products" className="hover:text-yellow-300 transition">Products</a>
            <a href="#services" className="hover:text-yellow-300 transition">Services</a>
            <a href="#about" className="hover:text-yellow-300 transition">About Us</a>
            <a href="#contact" className="hover:text-yellow-300 transition">Contact Us</a>
          </nav>

          <div className="flex items-center gap-3">
            <Link
              to="/login"
              className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-emerald-500 to-emerald-600 px-4 py-2 text-xs font-extrabold text-white shadow-lg shadow-emerald-950/70 transition hover:from-emerald-400 hover:to-emerald-500"
            >
              <LogIn className="h-4 w-4" /> Sign In
            </Link>
          </div>
        </div>
      </header>

      {/* Hero Section with John Deere Tractor Image + Short Video Button */}
      <section className="relative overflow-hidden border-b border-slate-800">
        <div className="absolute inset-0">
          <img
            src="/images/login-bg.jpg"
            alt="John Deere Tractor in Green Field"
            className="h-full w-full object-cover object-center opacity-85"
          />
          <div className="absolute inset-0 bg-gradient-to-r from-slate-950/90 via-slate-950/55 to-slate-950/20" />
        </div>

        <div className="relative mx-auto grid max-w-7xl grid-cols-1 items-center gap-10 px-4 py-16 sm:px-6 lg:grid-cols-12 lg:py-24">
          <div className="lg:col-span-7 space-y-6">
            <span className="inline-flex items-center gap-2 rounded-full border border-yellow-400/40 bg-yellow-400/10 px-3.5 py-1 text-xs font-bold text-yellow-300">
              <Award className="h-4 w-4" /> Jai Kishan Trader · Trusted Across 3 Branches
            </span>
            <h2 className="text-4xl font-extrabold tracking-tight text-white sm:text-5xl lg:text-6xl leading-[1.08]">
              Power Your Farm With{' '}
              <span className="bg-gradient-to-r from-emerald-400 to-yellow-300 bg-clip-text text-transparent">
                John Deere Excellence
              </span>
            </h2>
            <p className="max-w-xl text-sm leading-relaxed text-slate-200 sm:text-base">
              John Deere tractors, genuine OEM spare parts, express workshop service, instant bank finance aur best old tractor exchange — ab Jai Kishan Trader ke teeno offices me.
            </p>
            <div className="flex flex-wrap items-center gap-3 pt-1">
              <a
                href="#products"
                className="inline-flex items-center gap-2 rounded-xl bg-yellow-400 px-5 py-3 text-xs font-extrabold text-slate-950 shadow-lg transition hover:bg-yellow-300"
              >
                Explore Tractor Models <ArrowRight className="h-4 w-4" />
              </a>
              <button
                type="button"
                onClick={() => setVideoOpen(true)}
                className="inline-flex items-center gap-2 rounded-xl border border-yellow-400/50 bg-slate-900/80 px-5 py-3 text-xs font-extrabold text-yellow-300 backdrop-blur transition hover:bg-yellow-400 hover:text-slate-950"
              >
                <Play className="h-4 w-4 fill-current" /> Watch Short Video
              </button>
              <Link
                to="/login"
                className="inline-flex items-center gap-2 rounded-xl border border-emerald-500/40 bg-emerald-950/60 px-5 py-3 text-xs font-bold text-emerald-200 backdrop-blur transition hover:bg-emerald-900/70"
              >
                <ShieldCheck className="h-4 w-4 text-emerald-400" /> Staff / Owner Sign In
              </Link>
            </div>
            <div className="flex flex-wrap gap-6 pt-3 text-xs text-slate-200">
              <span className="inline-flex items-center gap-1.5"><CheckCircle2 className="h-4 w-4 text-emerald-400" /> Helpline: 7360015810 / 7360015802</span>
              <span className="inline-flex items-center gap-1.5"><CheckCircle2 className="h-4 w-4 text-emerald-400" /> Main HQ · Branch 1 · Branch 2</span>
            </div>
          </div>

          <div className="lg:col-span-5">
            <div className="overflow-hidden rounded-3xl border border-emerald-500/30 bg-slate-900/70 p-2.5 shadow-2xl backdrop-blur">
              <img
                src="/images/login-bg.jpg"
                alt="John Deere Green & Yellow Tractor"
                className="h-72 w-full rounded-2xl object-cover sm:h-80"
              />
              <div className="flex items-center justify-between px-4 py-3 text-xs">
                <div>
                  <div className="font-extrabold text-white">John Deere 5050D / 5310</div>
                  <div className="text-[11px] text-emerald-300">Available for Free Field Demo</div>
                </div>
                <button
                  type="button"
                  onClick={() => jumpToContact('John Deere 5050D (4WD / 2WD)')}
                  className="rounded-lg bg-emerald-600 px-3.5 py-2 font-bold text-white hover:bg-emerald-500"
                >
                  Book Demo
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Products Section */}
      <section id="products" className="mx-auto max-w-7xl px-4 py-16 sm:px-6">
        <div className="mb-10 flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <span className="text-xs font-bold uppercase tracking-widest text-emerald-400">Jai Kishan Trader Lineup</span>
            <h3 className="mt-1 text-2xl font-extrabold sm:text-3xl">Featured Tractor Products</h3>
          </div>
          <p className="text-xs text-slate-400">*On-road price varies by state subsidy, implements & exchange value.</p>
        </div>

        <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-4">
          {PRODUCTS.map((p) => (
            <div
              key={p.name}
              className="flex flex-col justify-between rounded-2xl border border-slate-800 bg-slate-900/80 p-5 transition hover:border-emerald-500/50 hover:-translate-y-0.5"
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[10px] font-bold text-emerald-300 border border-emerald-500/20">
                    {p.highlight}
                  </span>
                  <span className="text-[11px] font-semibold text-yellow-300">{p.hp}</span>
                </div>
                <h4 className="mt-3 text-base font-extrabold text-white">{p.name}</h4>
                <p className="mt-2 text-xs leading-relaxed text-slate-400">{p.desc}</p>
              </div>
              <div className="mt-5 border-t border-slate-800 pt-3 flex items-center justify-between">
                <span className="text-xs font-extrabold text-emerald-300">{p.price}</span>
                <button
                  type="button"
                  onClick={() => jumpToContact(p.name)}
                  className="text-[11px] font-bold text-yellow-300 hover:underline"
                >
                  Book Demo →
                </button>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Services Section */}
      <section id="services" className="border-y border-slate-800 bg-slate-900/40 py-16">
        <div className="mx-auto max-w-7xl px-4 sm:px-6">
          <div className="mb-10 max-w-2xl">
            <span className="text-xs font-bold uppercase tracking-widest text-yellow-400">360° Farmer Support</span>
            <h3 className="mt-1 text-2xl font-extrabold sm:text-3xl">Showroom Services</h3>
            <p className="mt-2 text-xs text-slate-400 sm:text-sm">
              Sales ke baad bhi poori service — workshop, genuine spares, bank finance, aur purane tractor ka sahi daam.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {SERVICES.map((sv) => {
              const Icon = sv.icon;
              return (
                <div key={sv.title} className="rounded-2xl border border-slate-800 bg-slate-950/70 p-5">
                  <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-600/20 text-emerald-400 border border-emerald-500/30">
                    <Icon className="h-5 w-5" />
                  </div>
                  <h4 className="mt-4 text-sm font-extrabold text-white">{sv.title}</h4>
                  <p className="mt-2 text-xs leading-relaxed text-slate-400">{sv.desc}</p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* About Us & Demo / Contact Us Form */}
      <section id="about" className="mx-auto max-w-7xl px-4 py-16 sm:px-6">
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
          {/* About Us with Phone Numbers & Office Addresses */}
          <div className="lg:col-span-6 space-y-5">
            <div>
              <span className="text-xs font-bold uppercase tracking-widest text-emerald-400">About Jai Kishan Trader</span>
              <h3 className="mt-1 text-2xl font-extrabold sm:text-3xl">
                Built for Farmers. Powered by Transparent Operations.
              </h3>
              <p className="mt-3 text-xs leading-relaxed text-slate-300 sm:text-sm">
                <strong>Jai Kishan Trader</strong> kisano ke liye John Deere tractors, genuine spare parts aur service ka sabse bharosemand showroom network hai. Hamare teeno offices me transparent billing, fast bank finance aur purane tractor ki best exchange keemat milti hai.
              </p>
            </div>

            <div className="space-y-3 text-xs text-slate-300">
              <div className="flex items-start gap-3 rounded-xl border border-slate-800 bg-slate-900/90 p-3.5">
                <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
                <div>
                  <div className="font-bold text-white">Main Office (District HQ)</div>
                  <div className="text-slate-400">NH-86 Highway, Near Krishi Mandi Gate, District HQ · Open 9:00 AM – 7:30 PM</div>
                </div>
              </div>
              <div className="flex items-start gap-3 rounded-xl border border-slate-800 bg-slate-900/90 p-3.5">
                <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-sky-400" />
                <div>
                  <div className="font-bold text-white">Branch Offices (Branch 1 & Branch 2)</div>
                  <div className="text-slate-400">Branch 1: Tehsil North Main Road | Branch 2: Highway Mandi Chowk</div>
                </div>
              </div>
              <div className="flex items-center gap-3 rounded-xl border border-emerald-500/30 bg-emerald-950/40 p-3.5">
                <Phone className="h-4 w-4 shrink-0 text-yellow-400" />
                <div>
                  <div className="font-bold text-white">Showroom Contact Numbers: 7360015810 , 7360015802</div>
                  <div className="text-emerald-300">Call anytime for Demo, Spare Parts, or Finance Inquiry</div>
                </div>
              </div>
            </div>
          </div>

          {/* Contact Us / Book Demo Form -> sends directly to Admin, Manager & Accountant Notification Bell! */}
          <div id="contact" className="lg:col-span-6 rounded-2xl border border-emerald-500/30 bg-slate-900/95 p-6 shadow-2xl">
            <span className="text-xs font-bold uppercase tracking-widest text-yellow-400">Book Demo / Contact Us</span>
            <h3 className="mt-1 text-xl font-extrabold text-white">Send Message Directly to Jai Kishan Trader Office</h3>
            <p className="mt-1 text-xs text-slate-400">
              Ye form submit hote hi hamare <strong>Admin, Manager aur Accountant</strong> ko instant notification mil jayegi.
            </p>

            {submittedMsg && (
              <div className="mt-4 rounded-xl border border-emerald-500/40 bg-emerald-950/70 p-3 text-xs font-semibold text-emerald-200">
                ✅ {submittedMsg}
              </div>
            )}
            {submitErr && (
              <div className="mt-4 rounded-xl border border-rose-500/40 bg-rose-950/70 p-3 text-xs font-semibold text-rose-200">
                ⚠️ {submitErr}
              </div>
            )}

            <form onSubmit={handleInquirySubmit} className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
              <label className="text-xs font-semibold text-slate-300">
                Your Name *
                <input
                  required
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  placeholder="e.g. Ramesh Patel"
                  className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white outline-none focus:border-emerald-500"
                />
              </label>
              <label className="text-xs font-semibold text-slate-300">
                Mobile Number *
                <input
                  required
                  value={form.phone}
                  onChange={(e) => setForm({ ...form, phone: e.target.value })}
                  placeholder="e.g. 98260XXXXX"
                  className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white outline-none focus:border-emerald-500"
                />
              </label>
              <label className="text-xs font-semibold text-slate-300">
                Village / Place *
                <input
                  required
                  value={form.place}
                  onChange={(e) => setForm({ ...form, place: e.target.value })}
                  placeholder="e.g. Pipariya Kalan"
                  className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white outline-none focus:border-emerald-500"
                />
              </label>
              <label className="text-xs font-semibold text-slate-300">
                Select Tractor Model *
                <select
                  value={form.model}
                  onChange={(e) => setForm({ ...form, model: e.target.value })}
                  className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white outline-none focus:border-emerald-500"
                >
                  <option>John Deere 5050D (4WD / 2WD)</option>
                  <option>John Deere 5310 GearPro</option>
                  <option>John Deere 5045D PowerPro</option>
                  <option>Mahindra 575 / Swaraj 744 FE</option>
                  <option>Spare Parts / Workshop Service</option>
                  <option>Other</option>
                </select>
              </label>
              <label className="sm:col-span-2 text-xs font-semibold text-slate-300">
                Message / Inquiry
                <textarea
                  rows="3"
                  value={form.message}
                  onChange={(e) => setForm({ ...form, message: e.target.value })}
                  placeholder="Demo date, loan/exchange inquiry, or spare parts requirement..."
                  className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white outline-none focus:border-emerald-500"
                />
              </label>
              <div className="sm:col-span-2 pt-1">
                <button
                  type="submit"
                  disabled={submitting}
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-emerald-500 to-emerald-600 px-5 py-3 text-xs font-extrabold text-white shadow-lg hover:from-emerald-400 hover:to-emerald-500 disabled:opacity-60"
                >
                  <Send className="h-4 w-4" />
                  {submitting ? 'Sending to Office...' : 'Send to Office'}
                </button>
              </div>
            </form>
          </div>
        </div>
      </section>

      <VideoModal
        open={videoOpen}
        onClose={() => setVideoOpen(false)}
        onBookDemo={() => jumpToContact('John Deere 5050D (4WD / 2WD)')}
      />
    </div>
  );
}

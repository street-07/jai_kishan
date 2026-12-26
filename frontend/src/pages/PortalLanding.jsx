import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Award,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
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
import { apiFetch, warmBackend } from '../api';
import { Modal } from '../components/Modal';
import { VideoModal } from '../components/VideoModal';
import { ThemeToggle } from '../components/ThemeToggle';

const PRODUCTS = [
  {
    name: 'John Deere 5050D (4WD / 2WD)',
    hp: '50 HP · 3 Cylinder',
    highlight: 'Most Popular',
    image: '/images/login-bg.jpg?v=2',
    cardTitle: 'John Deere 5050D: Power, Mileage & Rotavator Specialist for Indian Farms',
    desc: 'High torque, dual clutch & planetary gear drive — built for rotavator, cultivator & heavy haulage.',
    price: 'Starting ₹7.85 Lakh*',
    fullDetails:
      'John Deere 5050D har kisan ki pehli pasand hai. Iska 2900 RPM PowerTech engine kam diesel me zyada taqat deta hai, aur planetary reduction rear axle heavy troli aur rotavator ke liye zabardast mazbooti deta hai.',
    specs: [
      { label: 'Engine', value: '50 HP, 3-Cylinder, 2100 Rated RPM (Coolant Cooled)' },
      { label: 'Gearbox', value: '8 Forward + 4 Reverse Collarshift' },
      { label: 'Hydraulics', value: '1600 kg Lifting Capacity (ADDC)' },
      { label: 'Brakes & Steering', value: 'Oil Immersed Disc Brakes · Power Steering' },
      { label: 'PTO', value: '540 RPM @ 2100 ERPM / Dual PTO Option' },
      { label: 'Best For', value: '7 ft Rotavator, Laser Leveler, Heavy Haulage' },
    ],
    highlights: [
      '5 Years / 5000 Hours John Deere Standard Warranty',
      '2WD & 4WD dono variants showroom me ready stock',
      'Low down payment & instant bank finance facility available',
    ],
  },
  {
    name: 'John Deere 5310 GearPro',
    hp: '55 HP · Turbocharged',
    highlight: 'Heavy Duty',
    image: '/images/product-5310.jpg',
    cardTitle: 'John Deere 5310 GearPro: 55 HP Turbo Power for Heavy Implements',
    desc: '12F + 4R Collarshift gearbox with power steering & oil-immersed disc brakes for multi-crop farming.',
    price: 'Starting ₹9.40 Lakh*',
    fullDetails:
      'John Deere 5310 GearPro bade khet aur commercial kaam ke liye bana hai. Turbocharged HPCR/inline engine, 12F+4R speed options aur 2000 kg high-lift hydraulics super seeder aur straw reaper ko aasani se chalata hai.',
    specs: [
      { label: 'Engine', value: '55 HP, 3-Cylinder Turbocharged Engine' },
      { label: 'Gearbox', value: '12 Forward + 4 Reverse GearPro (Collarshift)' },
      { label: 'Hydraulics', value: '2000 kgf–2500 kgf Heavy Lift Capacity' },
      { label: 'Brakes & Steering', value: 'Self-Adjusting Oil Immersed Brakes · Tilt Steering' },
      { label: 'Fuel Tank', value: '68 Litres Long-Shift Capacity' },
      { label: 'Best For', value: 'Super Seeder, Straw Reaper, 9 ft Rotavator, Dozer' },
    ],
    highlights: [
      'Reverse PTO & Dual Clutch option for jam-free thresher work',
      'Piston cooling spray jet for longer engine life in peak summer',
      'Top resale value aur quick finance approval at Jai Kisan Traders',
    ],
  },
  {
    name: 'John Deere 5045D PowerPro',
    hp: '46 HP · Fuel Saver',
    highlight: 'Best Mileage',
    image: '/images/product-5045d.jpg',
    cardTitle: 'John Deere 5045D PowerPro: Best-in-Class Diesel Savings on Every Acre',
    desc: 'Ideal for medium-scale farmers seeking smooth hydraulics, low maintenance & top resale value.',
    price: 'Starting ₹7.20 Lakh*',
    fullDetails:
      'John Deere 5045D PowerPro medium aur multi-crop kheti ke liye sabse bharosemand aur fuel-efficient tractor hai. Kam maintenance kharch aur smooth clutch operation se din bhar bina thakan kheti hoti hai.',
    specs: [
      { label: 'Engine', value: '46 HP, 3-Cylinder Naturally Aspirated' },
      { label: 'Gearbox', value: '8 Forward + 4 Reverse Collarshift' },
      { label: 'Hydraulics', value: '1600 kg Lifting Capacity with EQRL' },
      { label: 'Brakes & Steering', value: 'Oil Immersed Disc Brakes · Power Steering' },
      { label: 'Fuel Tank', value: '60 Litres' },
      { label: 'Best For', value: 'Cultivator, MB Plough, Seed Drill, Trolley' },
    ],
    highlights: [
      'EQRL (Easy Quick Raise & Lower) single button implement control',
      'Low service cost with genuine OEM filter kit support',
      'Attractive exchange offer on any old tractor at all 3 branches',
    ],
  },
  {
    name: 'Mahindra 575 / Swaraj 744 FE',
    hp: '47–48 HP · Multi-Brand',
    highlight: 'Exchange Ready',
    image: '/images/tractor-hero.jpg',
    cardTitle: 'Certified Exchange & Multi-Brand Tractors: Checked with Full RC',
    desc: 'Verified used & multi-brand tractors available with full RC, warranty support & easy loan.',
    price: 'Starting ₹6.90 Lakh*',
    fullDetails:
      'Jai Kisan Traders par certified multi-brand aur exchange tractors full workshop inspection ke baad diye jaate hain. Har tractor ki engine health, gearbox, tyre aur RC paperwork verify hoti hai.',
    specs: [
      { label: 'Engine Range', value: '45 HP – 50 HP Multi-Brand Certified Units' },
      { label: 'Inspection', value: '40-Point Workshop Check & Fresh Engine Oil Service' },
      { label: 'Documentation', value: 'Verified RC, NOC & Clear Hypothecation Transfer' },
      { label: 'Hydraulics', value: '1500 kg – 1700 kg Tested Lift Pressure' },
      { label: 'Finance', value: 'Up to 75% Bank / NBFC Loan Support' },
      { label: 'Best For', value: 'Budget Farming, Second Tractor & Haulage Business' },
    ],
    highlights: [
      'Old tractor exchange valuation within 30 minutes at showroom',
      'Zero hidden charges — direct owner-verified billing & ledger',
      'Available across Main HQ, Branch 1 & Branch 2',
    ],
  },
  {
    name: 'John Deere 5405 GearPro 4WD',
    hp: '63 HP · CRDi Turbo',
    highlight: 'Pro Farming',
    image: '/images/hero-main.jpg?v=2',
    cardTitle: 'John Deere 5405 GearPro 4WD: Heavy-Duty 63 HP Powerhouse',
    desc: 'Trem IV compliant CRDi engine with 12F + 4R Creeper/GearPro transmission for large commercial farms.',
    price: 'Starting ₹10.65 Lakh*',
    fullDetails:
      'Bade khet, potato planter, heavy baler aur combine/harvester loader ke liye John Deere 5405 GearPro 4WD behtareen power aur traction deta hai.',
    specs: [
      { label: 'Engine', value: '63 HP, 3-Cylinder CRDi Turbocharged' },
      { label: 'Drive Type', value: 'Full 4WD Front Axle with High Lug Traction' },
      { label: 'Hydraulics', value: '2000 kg – 2500 kg Heavy Lift' },
      { label: 'Gearbox', value: '12 Forward + 4 Reverse Synchronized' },
      { label: 'PTO', value: '540 & 540E Economy Dual PTO' },
      { label: 'Best For', value: 'Harvester Loader, Baler, Mulcher, Heavy Trolley' },
    ],
    highlights: [
      'Economy PTO saves up to 20% diesel in spraying & light PTO jobs',
      'Spacious ergonomic operator platform with dual acting power steering',
      'Priority workshop support & doorstep demo booking available',
    ],
  },
  {
    name: 'John Deere 5105 4WD',
    hp: '40 HP · Compact 4WD',
    highlight: 'Puddling Master',
    image: '/images/product-5045d.jpg',
    cardTitle: 'John Deere 5105 4WD: Compact 40 HP Champion for Puddling & Orchards',
    desc: 'Sealed front axle with high ground clearance — unstoppable in wet paddy fields & inter-row work.',
    price: 'Starting ₹6.85 Lakh*',
    fullDetails:
      'Dhaan ki kheti (puddling), bagwani aur chhote-medium khet ke liye John Deere 5105 4WD kam size me 4-wheel grip deta hai bina keechad me fanse.',
    specs: [
      { label: 'Engine', value: '40 HP, 3-Cylinder 2900 Engine Series' },
      { label: 'Drive Type', value: '4WD Waterproof Sealed Front Axle' },
      { label: 'Gearbox', value: '8 Forward + 4 Reverse Collarshift' },
      { label: 'Hydraulics', value: '1600 kg Lifting Capacity' },
      { label: 'Brakes', value: 'Oil Immersed Disc Brakes' },
      { label: 'Best For', value: 'Paddy Puddling, Orchard Spray, 6 ft Rotavator' },
    ],
    highlights: [
      'Sealed 4WD axle keeps mud & water out during paddy season',
      'High backup torque with top diesel economy in 40 HP class',
      'Fast subsidy & loan documentation support at Jai Kisan Traders',
    ],
  },
  {
    name: 'John Deere 5210 GearPro',
    hp: '50 HP · 12F+4R',
    highlight: 'All-Rounder',
    image: '/images/product-5310.jpg',
    cardTitle: 'John Deere 5210 GearPro: 12-Speed Precision for Every Implement',
    desc: 'Extra speed steps with 2000 kg hydraulic lift — ideal balance of speed, power & comfort.',
    price: 'Starting ₹8.75 Lakh*',
    fullDetails:
      'John Deere 5210 GearPro 50 HP category me 12F+4R gears aur heavy-duty rear axle ke saath har season ke implements ko perfect speed match deta hai.',
    specs: [
      { label: 'Engine', value: '50 HP, 3-Cylinder Turbo/High-Torque' },
      { label: 'Gearbox', value: '12 Forward + 4 Reverse GearPro' },
      { label: 'Hydraulics', value: '2000 kg Heavy Lifting Capacity' },
      { label: 'Brakes & Steering', value: 'Oil Immersed Disc Brakes · Power Steering' },
      { label: 'Fuel Tank', value: '68 Litres' },
      { label: 'Best For', value: 'Super Seeder, Potato Diggers, Laser Leveler' },
    ],
    highlights: [
      'Planetary gear reduction lowers axle stress under heavy load',
      'Independent PTO lever for effortless operation',
      'Ready delivery at Main HQ, Branch 1 & Branch 2',
    ],
  },
  {
    name: 'GreenSystem Super Seeder & Implements',
    hp: 'OEM Implements',
    highlight: 'Subsidy Ready',
    image: '/images/login-bg.jpg?v=2',
    cardTitle: 'John Deere GreenSystem Implements: Super Seeder, Rotavator & Plough',
    desc: 'Genuine John Deere rotavators, MB ploughs & super seeders with full warranty & subsidy billing.',
    price: 'Starting ₹1.15 Lakh*',
    fullDetails:
      'Tractor ke saath genuine John Deere GreenSystem Rotavator, Laser Land Leveler, aur Super Seeder ek hi chhat ke neeche GST & subsidy-ready bill ke saath milta hai.',
    specs: [
      { label: 'Available Models', value: 'Rotavator (5–8 ft), Super Seeder, MB Plough, Loader' },
      { label: 'Blade Quality', value: 'Boron Steel Long-Life Blades' },
      { label: 'Compatibility', value: '35 HP – 75 HP All Tractor Models' },
      { label: 'Billing', value: '100% GST & State Agri-Subsidy Eligible Invoice' },
      { label: 'Spare Parts', value: 'Genuine Seals, Bearings & Gears Always in Stock' },
      { label: 'Best For', value: 'Zero-Burn Paddy Straw Management & Seedbed Prep' },
    ],
    highlights: [
      'Combo tractor + implement package discount available',
      'Express workshop fitting & field calibration included',
      'All genuine spare parts tracked & guaranteed at Jai Kisan Traders',
    ],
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
  const [productPage, setProductPage] = useState(1);
  const [activeProduct, setActiveProduct] = useState(null);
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

  useEffect(() => {
    warmBackend();
  }, []);

  const PRODUCTS_PER_PAGE = 4;
  const totalProductPages = Math.ceil(PRODUCTS.length / PRODUCTS_PER_PAGE);
  const visibleProducts = PRODUCTS.slice(
    (productPage - 1) * PRODUCTS_PER_PAGE,
    productPage * PRODUCTS_PER_PAGE
  );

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
      setSubmittedMsg('Dhanyavaad! Aapki Demo / Inquiry Jai Kisan Traders ke Admin, Manager aur Accountant ke Notification me bhej di gayi hai. Jaldi call aayega!');
      setForm({ name: '', phone: '', place: '', model: 'John Deere 5050D (4WD / 2WD)', message: '' });
    } catch (err) {
      setSubmitErr(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="relative min-h-screen w-full overflow-x-hidden bg-[#020617] text-white scroll-smooth">
      {/* Single Full-Page Fixed Studio Tractor Background */}
      <div className="fixed inset-0 z-0 pointer-events-none bg-[#020617]">
        <img
          src="/images/hero-main.jpg?v=2"
          alt="Jai Kisan Traders John Deere Studio Tractor Background"
          className="h-full w-full object-cover object-[76%_35%] sm:object-center opacity-55 sm:opacity-100"
        />
        <div className="absolute inset-0 bg-gradient-to-b from-[#020617]/80 via-[#020617]/55 to-[#020617]/90 sm:bg-gradient-to-r sm:from-[#020617]/80 sm:via-[#020617]/35 sm:to-[#020617]/20" />
        <div className="hidden sm:block absolute inset-0 bg-gradient-to-b from-transparent via-[#020617]/25 to-[#020617]/75" />
      </div>

      {/* Sticky Top Navbar */}
      <header className="sticky top-0 z-40 border-b border-emerald-900/50 bg-[#020617]/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-2 px-3.5 py-2.5 sm:px-6 sm:py-3">
          <Link to="/" className="flex min-w-0 items-center gap-2.5 sm:gap-3 group">
            <img
              src="/images/logo.png?v=2"
              alt="Jai Kisan Traders Logo"
              className="h-9 w-9 sm:h-11 sm:w-11 shrink-0 rounded-xl border border-yellow-400/50 bg-white p-0.5 object-contain shadow-lg group-hover:scale-105 transition"
            />
            <div className="min-w-0">
              <h1 className="truncate text-[15px] sm:text-lg font-extrabold tracking-tight text-white">
                Jai Kisan <span className="text-yellow-400">Traders</span>
              </h1>
              <p className="truncate text-[9.5px] sm:text-[10px] font-semibold uppercase tracking-wider text-emerald-300">
                <span className="sm:hidden">John Deere · Hazaribagh</span>
                <span className="hidden sm:inline">Authorized John Deere &amp; Tractor Showroom</span>
              </p>
            </div>
          </Link>

          <nav className="hidden items-center gap-7 text-xs font-semibold text-slate-300 md:flex">
            <a href="#products" className="hover:text-yellow-300 transition">Products</a>
            <a href="#services" className="hover:text-yellow-300 transition">Services</a>
            <a href="#about" className="hover:text-yellow-300 transition">About Us</a>
            <a href="#contact" className="hover:text-yellow-300 transition">Contact Us</a>
          </nav>

          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2.5">
            <ThemeToggle darkHeader />
            <Link
              to="/login"
              className="inline-flex items-center gap-1.5 sm:gap-2 rounded-xl bg-gradient-to-r from-emerald-500 to-emerald-600 px-3 py-1.5 sm:px-4 sm:py-2 text-xs font-extrabold text-white shadow-lg shadow-emerald-950/70 transition hover:from-emerald-400 hover:to-emerald-500"
            >
              <LogIn className="h-3.5 w-3.5 sm:h-4 sm:w-4" /> Sign In
            </Link>
          </div>
        </div>
        {/* Mobile Quick Jump Strip */}
        <nav className="grid grid-cols-4 gap-1.5 border-t border-emerald-900/40 px-3 py-2 text-center text-[11px] font-semibold text-slate-200 md:hidden">
          <a href="#products" className="rounded-lg bg-white/10 px-2 py-1.5 hover:bg-emerald-500/20">Products</a>
          <a href="#services" className="rounded-lg bg-white/10 px-2 py-1.5 hover:bg-emerald-500/20">Services</a>
          <a href="#about" className="rounded-lg bg-white/10 px-2 py-1.5 hover:bg-emerald-500/20">About</a>
          <a href="#contact" className="rounded-lg bg-emerald-500/25 text-emerald-200 px-2 py-1.5">Demo</a>
        </nav>
      </header>

      {/* Hero Section — transparent over fixed studio tractor background */}
      <section className="relative z-10 sm:min-h-[82vh] flex items-center">
        <div className="mx-auto grid w-full max-w-7xl grid-cols-1 items-center gap-6 sm:gap-10 px-3.5 py-6 sm:px-6 sm:py-14 lg:grid-cols-12 lg:py-20">
          <div className="lg:col-span-7 space-y-4 sm:space-y-6">
            <span className="inline-flex items-center gap-1.5 sm:gap-2 rounded-full border border-yellow-400/40 bg-yellow-400/10 px-3 py-1 text-[11px] sm:text-xs font-bold text-yellow-300">
              <Award className="h-3.5 w-3.5 sm:h-4 sm:w-4 shrink-0" /> Jai Kisan Traders · Trusted Across 3 Branches
            </span>
            <h2 className="text-[28px] font-extrabold tracking-tight text-white sm:text-5xl lg:text-6xl leading-[1.12]">
              Power Your Farm With{' '}
              <span className="bg-gradient-to-r from-emerald-400 to-yellow-300 bg-clip-text text-transparent">
                John Deere Excellence
              </span>
            </h2>
            <p className="max-w-xl text-[13px] leading-relaxed text-slate-200 sm:text-base">
              John Deere tractors, genuine OEM spare parts, express workshop service, instant bank finance aur best old tractor exchange — ab Jai Kisan Traders ke teeno offices me.
            </p>

            {/* Mobile Featured Showroom Photo Banner (so tractor looks sharp above the fold on phones) */}
            <div className="relative overflow-hidden rounded-2xl border border-emerald-500/35 bg-slate-900/90 shadow-2xl sm:hidden">
              <img
                src="/images/hero-main.jpg?v=2"
                alt="John Deere Tractor at Jai Kisan Traders"
                className="h-44 w-full object-cover object-right"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-slate-950/20 to-transparent" />
              <div className="absolute bottom-3 left-3.5 right-3.5 flex items-center justify-between gap-2">
                <div>
                  <div className="text-xs font-extrabold text-white">John Deere 5050D / 5310</div>
                  <div className="text-[10px] font-semibold text-emerald-300">Available for Free Field Demo</div>
                </div>
                <button
                  type="button"
                  onClick={() => jumpToContact('John Deere 5050D (4WD / 2WD)')}
                  className="shrink-0 rounded-lg bg-emerald-500 px-3 py-1.5 text-[11px] font-extrabold text-slate-950 shadow"
                >
                  Book Demo
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5 pt-1 sm:flex sm:flex-wrap sm:items-center sm:gap-3">
              <a
                href="#products"
                className="col-span-2 inline-flex items-center justify-center gap-2 rounded-xl bg-yellow-400 px-5 py-3 text-xs font-extrabold text-slate-950 shadow-lg transition hover:bg-yellow-300"
              >
                Explore Tractor Models <ArrowRight className="h-4 w-4" />
              </a>
              <button
                type="button"
                onClick={() => setVideoOpen(true)}
                className="inline-flex items-center justify-center gap-1.5 sm:gap-2 rounded-xl border border-yellow-400/50 bg-slate-900/85 px-3 sm:px-5 py-2.5 sm:py-3 text-[11px] sm:text-xs font-extrabold text-yellow-300 backdrop-blur transition hover:bg-yellow-400 hover:text-slate-950"
              >
                <Play className="h-3.5 w-3.5 sm:h-4 sm:w-4 fill-current shrink-0" /> Watch Video
              </button>
              <Link
                to="/login"
                className="inline-flex items-center justify-center gap-1.5 sm:gap-2 rounded-xl border border-emerald-500/40 bg-emerald-950/70 px-3 sm:px-5 py-2.5 sm:py-3 text-[11px] sm:text-xs font-bold text-emerald-200 backdrop-blur transition hover:bg-emerald-900/70"
              >
                <ShieldCheck className="h-3.5 w-3.5 sm:h-4 sm:w-4 text-emerald-400 shrink-0" /> Staff / Admin
              </Link>
            </div>
            <div className="space-y-3 pt-1">
              <div className="flex flex-col gap-1.5 sm:flex-row sm:flex-wrap sm:items-center sm:gap-5 text-xs text-slate-200">
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
                  Helpline:{' '}
                  <a href="tel:7360015810" className="font-bold text-yellow-300 hover:underline">7360015810</a>
                  {' / '}
                  <a href="tel:7360015802" className="font-bold text-yellow-300 hover:underline">7360015802</a>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" /> Main HQ · Branch 1 · Branch 2
                </span>
              </div>

              {/* Compact Field Demo Callout Placed Directly Below Helpline (Desktop/Tablet) */}
              <div className="hidden sm:inline-flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-emerald-500/40 bg-slate-900/80 px-4 py-2.5 text-xs backdrop-blur-md shadow-xl">
                <div>
                  <div className="font-extrabold text-white">John Deere 5050D / 5310</div>
                  <div className="text-[11px] text-emerald-300">Available for Free Field Demo</div>
                </div>
                <button
                  type="button"
                  onClick={() => jumpToContact('John Deere 5050D (4WD / 2WD)')}
                  className="shrink-0 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-extrabold text-white shadow-md transition hover:bg-emerald-500"
                >
                  Book Demo
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Products Section — Photo showcase cards with Read more modal & pagination */}
      <section id="products" className="relative z-10 w-full py-10 sm:py-16">
        <div className="mx-auto max-w-7xl px-3.5 sm:px-6">
          <div className="mb-6 sm:mb-10 flex flex-col gap-1.5 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <span className="text-[11px] sm:text-xs font-bold uppercase tracking-widest text-emerald-400">Jai Kisan Traders Lineup</span>
              <h3 className="mt-1 text-xl font-extrabold sm:text-3xl">Featured Tractor Products</h3>
            </div>
            <p className="text-[11px] sm:text-xs text-slate-300">*Click Read more on any tractor for full specifications &amp; demo quote.</p>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:gap-6 md:grid-cols-2 lg:grid-cols-4">
            {visibleProducts.map((p) => (
              <div
                key={p.name}
                className="group flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white text-slate-900 shadow-xl transition hover:-translate-y-1 hover:border-emerald-500/70 hover:shadow-2xl dark:border-slate-700 dark:bg-slate-900 dark:text-white"
              >
                <div className="relative h-44 sm:h-48 w-full overflow-hidden bg-slate-100 dark:bg-slate-800">
                  <img
                    src={p.image}
                    alt={p.name}
                    className="h-full w-full object-cover transition duration-500 group-hover:scale-105"
                  />
                  <div className="absolute inset-x-0 bottom-0 h-14 bg-gradient-to-t from-black/70 via-black/25 to-transparent" />
                  <div className="absolute top-3 left-3 flex items-center gap-1.5">
                    <span className="rounded-full bg-[#367c2b] px-2.5 py-0.5 text-[10px] font-bold text-white shadow">
                      {p.highlight}
                    </span>
                  </div>
                  <div className="absolute bottom-2.5 left-3 right-3 flex items-center justify-between text-[11px] font-bold text-white">
                    <span>{p.hp}</span>
                    <span className="rounded bg-black/55 px-2 py-0.5 text-yellow-300">{p.price}</span>
                  </div>
                </div>

                <div className="flex flex-1 flex-col justify-between p-4 sm:p-5">
                  <div>
                    <h4 className="text-[15px] font-extrabold leading-snug text-slate-900 dark:text-white">
                      {p.cardTitle}
                    </h4>
                    <p className="mt-2 line-clamp-2 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                      {p.desc}
                    </p>
                  </div>

                  <div className="mt-5 flex items-center justify-between pt-2">
                    <button
                      type="button"
                      onClick={() => setActiveProduct(p)}
                      className="inline-flex items-center justify-center rounded-full bg-[#367c2b] px-5 py-2 text-xs font-bold text-white shadow-md transition hover:bg-[#2c6622] focus:outline-none focus:ring-2 focus:ring-emerald-400"
                    >
                      Read more
                    </button>
                    <button
                      type="button"
                      onClick={() => jumpToContact(p.name)}
                      className="text-xs font-bold text-emerald-700 hover:underline dark:text-emerald-400"
                    >
                      Book Demo →
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>

          {/* Pagination Controls (< 1 2 >) */}
          {totalProductPages > 1 && (
            <div className="mt-8 flex items-center justify-center gap-2">
              <button
                type="button"
                onClick={() => setProductPage((prev) => Math.max(1, prev - 1))}
                disabled={productPage === 1}
                aria-label="Previous product page"
                className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-300 bg-white text-slate-700 shadow-sm transition hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-45 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              {Array.from({ length: totalProductPages }, (_, i) => i + 1).map((pageNum) => (
                <button
                  key={pageNum}
                  type="button"
                  onClick={() => setProductPage(pageNum)}
                  className={`flex h-9 w-9 items-center justify-center rounded-lg border text-xs font-extrabold shadow-sm transition ${
                    productPage === pageNum
                      ? 'border-[#367c2b] bg-[#367c2b] text-white'
                      : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800'
                  }`}
                >
                  {pageNum}
                </button>
              ))}
              <button
                type="button"
                onClick={() => setProductPage((prev) => Math.min(totalProductPages, prev + 1))}
                disabled={productPage === totalProductPages}
                aria-label="Next product page"
                className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-300 bg-white text-slate-700 shadow-sm transition hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-45 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          )}
        </div>
      </section>

      {/* Services Section — background tractor remains visible behind cards */}
      <section id="services" className="relative z-10 w-full border-y border-white/10 bg-[#020617]/55 py-10 sm:py-16">
        <div className="mx-auto max-w-7xl px-3.5 sm:px-6">
          <div className="mb-6 sm:mb-10 max-w-2xl">
            <span className="text-[11px] sm:text-xs font-bold uppercase tracking-widest text-yellow-400">360° Farmer Support</span>
            <h3 className="mt-1 text-xl font-extrabold sm:text-3xl">Showroom Services</h3>
            <p className="mt-1.5 sm:mt-2 text-xs text-slate-300 sm:text-sm">
              Sales ke baad bhi poori service — workshop, genuine spares, bank finance, aur purane tractor ka sahi daam.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {SERVICES.map((sv) => {
              const Icon = sv.icon;
              return (
                <div key={sv.title} className="rounded-2xl border border-slate-800 bg-slate-950/80 p-4 sm:p-5">
                  <div className="flex h-10 w-10 sm:h-11 sm:w-11 items-center justify-center rounded-xl bg-emerald-600/20 text-emerald-400 border border-emerald-500/30">
                    <Icon className="h-5 w-5" />
                  </div>
                  <h4 className="mt-3 sm:mt-4 text-sm font-extrabold text-white">{sv.title}</h4>
                  <p className="mt-1.5 sm:mt-2 text-xs leading-relaxed text-slate-300 sm:text-slate-400">{sv.desc}</p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* About Us & Demo / Contact Us Form — background tractor remains visible behind cards */}
      <section id="about" className="relative z-10 w-full bg-[#020617]/50 py-10 sm:py-16">
        <div className="mx-auto max-w-7xl px-3.5 sm:px-6">
          <div className="grid grid-cols-1 gap-6 sm:gap-8 lg:grid-cols-12">
          {/* About Us with Phone Numbers & Office Addresses */}
          <div className="lg:col-span-6 space-y-4 sm:space-y-5">
            <div>
              <span className="text-[11px] sm:text-xs font-bold uppercase tracking-widest text-emerald-400">About Jai Kisan Traders</span>
              <h3 className="mt-1 text-xl font-extrabold sm:text-3xl">
                Built for Farmers. Powered by Transparent Operations.
              </h3>
              <p className="mt-3 text-xs leading-relaxed text-slate-300 sm:text-sm">
                <strong>Jai Kisan Traders</strong> kisano ke liye John Deere tractors, genuine spare parts aur service ka sabse bharosemand showroom network hai. Hamare teeno offices me transparent billing, fast bank finance aur purane tractor ki best exchange keemat milti hai.
              </p>
            </div>

            <div className="space-y-3 text-xs text-slate-300">
              <div className="flex items-start gap-3 rounded-xl border border-slate-800 bg-slate-900/90 p-3.5">
                <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
                <div>
                  <div className="font-bold text-white">Main HQ — Jai Kisan Traders</div>
                  <div className="text-slate-400">Near Bazar Samiti, Ranchi Patna Road, Hazaribagh, Jharkhand, 825301 · Open 9:00 AM – 7:30 PM</div>
                  <a
                    href="https://maps.app.goo.gl/2L29fm2hmqhZQ6tW8"
                    target="_blank"
                    rel="noreferrer"
                    className="mt-1 inline-flex items-center gap-1 text-[11px] font-bold text-emerald-400 hover:underline"
                  >
                    Open Showroom Location on Google Maps <ArrowRight className="h-3 w-3" />
                  </a>
                </div>
              </div>
              <div className="flex items-start gap-3 rounded-xl border border-slate-800 bg-slate-900/90 p-3.5">
                <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-sky-400" />
                <div className="space-y-0.5">
                  <div className="font-bold text-white">Branch Offices (Branch 1 &amp; Branch 2)</div>
                  <div className="text-slate-400">
                    <strong className="text-slate-200">Branch 1:</strong> Block More, Dhenga, Barkagaon, Jharkhand
                  </div>
                  <div className="text-slate-400">
                    <strong className="text-slate-200">Branch 2:</strong> Tapej, Chatra, Jharkhand
                  </div>
                </div>
              </div>
              <div className="flex items-start sm:items-center gap-3 rounded-xl border border-emerald-500/30 bg-emerald-950/50 p-3.5">
                <Phone className="h-4 w-4 shrink-0 mt-0.5 sm:mt-0 text-yellow-400" />
                <div>
                  <div className="font-bold text-white">
                    Showroom Contact:{' '}
                    <a href="tel:7360015810" className="text-yellow-300 hover:underline">7360015810</a>
                    {' , '}
                    <a href="tel:7360015802" className="text-yellow-300 hover:underline">7360015802</a>
                  </div>
                  <div className="text-emerald-300">Call anytime for Demo, Spare Parts, or Finance Inquiry</div>
                </div>
              </div>
            </div>
          </div>

          {/* Contact Us / Book Demo Form -> sends directly to Admin, Manager & Accountant Notification Bell! */}
          <div id="contact" className="lg:col-span-6 rounded-2xl border border-emerald-500/30 bg-slate-900/95 p-4 sm:p-6 shadow-2xl">
            <span className="text-[11px] sm:text-xs font-bold uppercase tracking-widest text-yellow-400">Book Demo / Contact Us</span>
            <h3 className="mt-1 text-lg sm:text-xl font-extrabold text-white">Send Message Directly to Jai Kisan Traders Office</h3>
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
                  <option>John Deere 5405 GearPro 4WD</option>
                  <option>John Deere 5105 4WD</option>
                  <option>John Deere 5210 GearPro</option>
                  <option>GreenSystem Super Seeder & Implements</option>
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
        </div>
      </section>

      <VideoModal
        open={videoOpen}
        onClose={() => setVideoOpen(false)}
        onBookDemo={() => jumpToContact('John Deere 5050D (4WD / 2WD)')}
      />

      {/* Product Read More Details Modal */}
      <Modal
        open={!!activeProduct}
        onClose={() => setActiveProduct(null)}
        title={activeProduct?.name || ''}
        subtitle={activeProduct ? `${activeProduct.hp} · ${activeProduct.price} · Jai Kisan Traders` : ''}
        size="max-w-2xl"
      >
        {activeProduct && (
          <div className="space-y-4">
            <div className="relative h-56 w-full overflow-hidden rounded-xl border border-slate-200 dark:border-slate-700">
              <img
                src={activeProduct.image}
                alt={activeProduct.name}
                className="h-full w-full object-cover"
              />
              <div className="absolute top-3 left-3 flex items-center gap-2">
                <span className="rounded-full bg-[#367c2b] px-3 py-1 text-xs font-bold text-white shadow">
                  {activeProduct.highlight}
                </span>
                <span className="rounded-full bg-slate-900/85 px-3 py-1 text-xs font-bold text-yellow-300 shadow">
                  {activeProduct.price}
                </span>
              </div>
            </div>

            <div className="rounded-xl bg-slate-50 p-3.5 text-xs leading-relaxed text-slate-700 dark:bg-slate-800/70 dark:text-slate-200">
              {activeProduct.fullDetails}
            </div>

            <div>
              <h4 className="mb-2 text-xs font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Key Technical Specifications
              </h4>
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                {activeProduct.specs.map((sp) => (
                  <div
                    key={sp.label}
                    className="rounded-xl border border-slate-200 bg-white p-2.5 dark:border-slate-700 dark:bg-slate-800/60"
                  >
                    <div className="text-[10px] font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                      {sp.label}
                    </div>
                    <div className="mt-0.5 text-xs font-bold text-slate-900 dark:text-white">
                      {sp.value}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div>
              <h4 className="mb-2 text-xs font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Showroom Benefits & Highlights
              </h4>
              <ul className="space-y-1.5">
                {activeProduct.highlights.map((item) => (
                  <li key={item} className="flex items-start gap-2 text-xs text-slate-700 dark:text-slate-200">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#367c2b] dark:text-emerald-400" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2.5 border-t border-slate-200 pt-3 dark:border-slate-700">
              <button
                type="button"
                onClick={() => setActiveProduct(null)}
                className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                Close
              </button>
              <button
                type="button"
                onClick={() => {
                  const selectedName = activeProduct.name;
                  setActiveProduct(null);
                  jumpToContact(selectedName);
                }}
                className="inline-flex items-center gap-1.5 rounded-full bg-[#367c2b] px-5 py-2 text-xs font-bold text-white shadow-md hover:bg-[#2c6622]"
              >
                Book Free Demo / Price Quote
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}

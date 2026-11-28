import { useState, useEffect } from 'react'
import {
  CreditCard,
  Smartphone,
  Building2,
  Lock,
  CheckCircle2,
  Loader2,
  ShieldCheck,
  X,
  Zap,
  ArrowRight,
} from 'lucide-react'

export default function RazorpayCheckoutSheet({
  isOpen,
  onClose,
  order,
  user,
  onSuccess,
}) {
  const [tab, setTab] = useState('card') // 'card' | 'upi' | 'netbanking'
  const [cardNumber, setCardNumber] = useState('4111 1111 1111 1111')
  const [cardExpiry, setCardExpiry] = useState('12/28')
  const [cardCvv, setCardCvv] = useState('123')
  const [cardHolder, setCardHolder] = useState(user?.name || 'Viraj Bankar')
  const [upiId, setUpiId] = useState('success@razorpay')
  const [selectedBank, setSelectedBank] = useState('HDFC')
  const [status, setStatus] = useState('idle') // 'idle' | 'processing' | 'success'
  const [paymentDetails, setPaymentDetails] = useState(null)

  useEffect(() => {
    if (isOpen) {
      setStatus('idle')
      setPaymentDetails(null)
      if (user?.name) setCardHolder(user.name)
    }
  }, [isOpen, user])

  if (!isOpen) return null

  const handleAutofillCard = () => {
    setCardNumber('4111 1111 1111 1111')
    setCardExpiry('12/28')
    setCardCvv('123')
    setCardHolder(user?.name || 'Viraj Bankar')
  }

  const handlePay = async () => {
    setStatus('processing')

    // Simulate realistic bank 3D secure network communication
    await new Promise((r) => setTimeout(r, 1400))

    const mockPaymentId = `pay_demo_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`
    const mockOrderId = order?.id || `order_demo_${Date.now()}`
    
    setPaymentDetails({
      paymentId: mockPaymentId,
      orderId: mockOrderId,
      amount: '499.00',
    })

    setStatus('success')

    // Trigger backend verification and user upgrade
    if (onSuccess) {
      await onSuccess({
        razorpay_order_id: mockOrderId,
        razorpay_payment_id: mockPaymentId,
        razorpay_signature: `sig_demo_${Date.now()}`,
      })
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm animate-in fade-in duration-200">
      <div className="relative w-full max-w-lg overflow-hidden rounded-2xl bg-white shadow-2xl border border-slate-200 text-slate-800">
        {/* Razorpay Authentic Header */}
        <div className="relative bg-[#0c2340] px-6 py-4 text-white">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="grid h-10 w-10 place-items-center rounded-xl bg-indigo-600 font-bold text-white shadow-md">
                IS
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="text-base font-bold tracking-tight text-white">IntervuSetu</h3>
                  <span className="rounded bg-amber-500/20 px-1.5 py-0.5 text-3xs font-bold uppercase tracking-wider text-amber-300 border border-amber-400/30">
                    Test Mode
                  </span>
                </div>
                <p className="text-xs text-slate-300">Candidate Pro Upgrade · One-time</p>
              </div>
            </div>

            <div className="text-right">
              <p className="text-2xs uppercase tracking-wider text-slate-400">Total Payable</p>
              <p className="text-xl font-extrabold text-white">₹499.00</p>
            </div>
          </div>

          <button
            onClick={onClose}
            disabled={status === 'processing'}
            className="absolute right-3 top-3 rounded-lg p-1 text-slate-400 hover:bg-white/10 hover:text-white transition disabled:opacity-40"
            aria-label="Close"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Test Mode Banner */}
        <div className="flex items-center justify-between bg-amber-50 px-5 py-2 border-b border-amber-200 text-amber-900 text-xs">
          <span className="flex items-center gap-1.5 font-medium">
            <Zap className="h-3.5 w-3.5 text-amber-600" />
            Razorpay Sandbox Simulator · No real money will be charged
          </span>
          {tab === 'card' && status === 'idle' && (
            <button
              onClick={handleAutofillCard}
              className="font-semibold text-indigo-700 underline hover:text-indigo-900"
            >
              Autofill Test Card
            </button>
          )}
        </div>

        {/* Processing State */}
        {status === 'processing' && (
          <div className="flex flex-col items-center justify-center p-12 text-center">
            <Loader2 className="h-12 w-12 animate-spin text-indigo-600" />
            <h4 className="mt-4 text-base font-bold text-slate-800">Processing Payment...</h4>
            <p className="mt-1 text-xs text-slate-500">
              Connecting securely with Razorpay payment gateway & bank 3D secure simulator.
            </p>
            <div className="mt-6 flex items-center gap-2 rounded-full bg-slate-100 px-4 py-1.5 text-2xs text-slate-600">
              <Lock className="h-3 w-3 text-slate-500" /> 256-bit End-to-End SSL Encryption
            </div>
          </div>
        )}

        {/* Success State */}
        {status === 'success' && paymentDetails && (
          <div className="p-8 text-center animate-in zoom-in-95 duration-200">
            <div className="mx-auto grid h-16 w-16 place-items-center rounded-full bg-emerald-100 text-emerald-600">
              <CheckCircle2 className="h-10 w-10" />
            </div>
            <h4 className="mt-4 text-xl font-bold text-slate-900">Payment Successful!</h4>
            <p className="mt-1 text-sm text-slate-600">
              ₹499.00 paid successfully to IntervuSetu
            </p>

            <div className="mt-6 rounded-xl bg-slate-50 p-4 border border-slate-200 text-left text-xs space-y-1.5">
              <div className="flex justify-between">
                <span className="text-slate-500">Payment ID:</span>
                <span className="font-mono font-semibold text-slate-800">{paymentDetails.paymentId}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Order ID:</span>
                <span className="font-mono font-semibold text-slate-800">{paymentDetails.orderId}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Status:</span>
                <span className="font-semibold text-emerald-600">Captured & Verified</span>
              </div>
            </div>

            <p className="mt-4 text-xs font-medium text-emerald-700">
              🎉 Your account has been upgraded to IntervuSetu Pro! Unlimited interviews unlocked.
            </p>

            <button
              onClick={onClose}
              className="mt-6 w-full rounded-xl bg-emerald-600 py-3 text-sm font-bold text-white hover:bg-emerald-700 transition shadow"
            >
              Continue to Dashboard
            </button>
          </div>
        )}

        {/* Main Payment Selection Form */}
        {status === 'idle' && (
          <div className="p-6">
            {/* Tabs */}
            <div className="grid grid-cols-3 gap-2 rounded-xl bg-slate-100 p-1 text-xs font-semibold text-slate-600">
              <button
                type="button"
                onClick={() => setTab('card')}
                className={`flex items-center justify-center gap-1.5 rounded-lg py-2 transition ${
                  tab === 'card'
                    ? 'bg-white text-indigo-700 shadow-sm'
                    : 'hover:text-slate-900'
                }`}
              >
                <CreditCard className="h-3.5 w-3.5" />
                Cards
              </button>
              <button
                type="button"
                onClick={() => setTab('upi')}
                className={`flex items-center justify-center gap-1.5 rounded-lg py-2 transition ${
                  tab === 'upi'
                    ? 'bg-white text-indigo-700 shadow-sm'
                    : 'hover:text-slate-900'
                }`}
              >
                <Smartphone className="h-3.5 w-3.5" />
                UPI / QR
              </button>
              <button
                type="button"
                onClick={() => setTab('netbanking')}
                className={`flex items-center justify-center gap-1.5 rounded-lg py-2 transition ${
                  tab === 'netbanking'
                    ? 'bg-white text-indigo-700 shadow-sm'
                    : 'hover:text-slate-900'
                }`}
              >
                <Building2 className="h-3.5 w-3.5" />
                Netbanking
              </button>
            </div>

            {/* TAB 1: CARD */}
            {tab === 'card' && (
              <div className="mt-5 space-y-3.5">
                <div>
                  <label className="block text-2xs font-bold uppercase tracking-wider text-slate-500 mb-1">
                    Card Number
                  </label>
                  <div className="relative">
                    <input
                      type="text"
                      value={cardNumber}
                      onChange={(e) => setCardNumber(e.target.value)}
                      placeholder="4111 1111 1111 1111"
                      className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm font-mono tracking-wide text-slate-800 placeholder-slate-400 focus:border-indigo-600 focus:outline-none focus:ring-1 focus:ring-indigo-600"
                    />
                    <span className="absolute right-3 top-2.5 rounded bg-indigo-50 px-2 py-0.5 text-3xs font-extrabold text-indigo-700 border border-indigo-200">
                      VISA TEST
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-2xs font-bold uppercase tracking-wider text-slate-500 mb-1">
                      Expiry Date
                    </label>
                    <input
                      type="text"
                      value={cardExpiry}
                      onChange={(e) => setCardExpiry(e.target.value)}
                      placeholder="MM/YY"
                      className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm font-mono text-slate-800 focus:border-indigo-600 focus:outline-none focus:ring-1 focus:ring-indigo-600"
                    />
                  </div>
                  <div>
                    <label className="block text-2xs font-bold uppercase tracking-wider text-slate-500 mb-1">
                      CVV
                    </label>
                    <input
                      type="password"
                      maxLength={4}
                      value={cardCvv}
                      onChange={(e) => setCardCvv(e.target.value)}
                      placeholder="123"
                      className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm font-mono text-slate-800 focus:border-indigo-600 focus:outline-none focus:ring-1 focus:ring-indigo-600"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-2xs font-bold uppercase tracking-wider text-slate-500 mb-1">
                    Cardholder Name
                  </label>
                  <input
                    type="text"
                    value={cardHolder}
                    onChange={(e) => setCardHolder(e.target.value)}
                    placeholder="Candidate Name"
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-800 focus:border-indigo-600 focus:outline-none focus:ring-1 focus:ring-indigo-600"
                  />
                </div>
              </div>
            )}

            {/* TAB 2: UPI */}
            {tab === 'upi' && (
              <div className="mt-5 space-y-4">
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-center">
                  <div className="mx-auto grid h-28 w-28 place-items-center rounded-lg bg-white p-2 shadow-sm border border-slate-200">
                    {/* Simulated QR Code SVG */}
                    <div className="grid grid-cols-4 gap-1 p-1">
                      <div className="h-5 w-5 bg-slate-900 rounded-sm"></div>
                      <div className="h-5 w-5 bg-slate-300 rounded-sm"></div>
                      <div className="h-5 w-5 bg-slate-400 rounded-sm"></div>
                      <div className="h-5 w-5 bg-slate-900 rounded-sm"></div>
                      <div className="h-5 w-5 bg-slate-300 rounded-sm"></div>
                      <div className="h-5 w-5 bg-slate-900 rounded-sm"></div>
                      <div className="h-5 w-5 bg-slate-900 rounded-sm"></div>
                      <div className="h-5 w-5 bg-slate-200 rounded-sm"></div>
                      <div className="h-5 w-5 bg-slate-900 rounded-sm"></div>
                      <div className="h-5 w-5 bg-slate-200 rounded-sm"></div>
                      <div className="h-5 w-5 bg-slate-900 rounded-sm"></div>
                      <div className="h-5 w-5 bg-slate-900 rounded-sm"></div>
                    </div>
                  </div>
                  <p className="mt-2 text-xs font-semibold text-slate-700">Scan with any UPI App</p>
                  <p className="text-2xs text-slate-500">Google Pay · PhonePe · Paytm · BHIM</p>
                </div>

                <div>
                  <label className="block text-2xs font-bold uppercase tracking-wider text-slate-500 mb-1">
                    Or Enter Test UPI ID / VPA
                  </label>
                  <input
                    type="text"
                    value={upiId}
                    onChange={(e) => setUpiId(e.target.value)}
                    placeholder="username@okhdfcbank"
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm font-mono text-slate-800 focus:border-indigo-600 focus:outline-none focus:ring-1 focus:ring-indigo-600"
                  />
                </div>
              </div>
            )}

            {/* TAB 3: NETBANKING */}
            {tab === 'netbanking' && (
              <div className="mt-5 space-y-3">
                <label className="block text-2xs font-bold uppercase tracking-wider text-slate-500 mb-1">
                  Select Bank
                </label>
                <div className="grid grid-cols-2 gap-2 text-xs font-medium">
                  {['HDFC Bank', 'ICICI Bank', 'State Bank of India', 'Axis Bank', 'Kotak Bank'].map((bank) => (
                    <button
                      key={bank}
                      type="button"
                      onClick={() => setSelectedBank(bank)}
                      className={`flex items-center gap-2 rounded-xl p-3 border text-left transition ${
                        selectedBank === bank
                          ? 'border-indigo-600 bg-indigo-50/70 text-indigo-900 font-bold'
                          : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300'
                      }`}
                    >
                      <Building2 className="h-4 w-4 shrink-0 text-slate-500" />
                      <span>{bank}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Pay Button */}
            <div className="mt-6">
              <button
                type="button"
                onClick={handlePay}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#2563eb] py-3.5 text-sm font-bold text-white shadow-lg hover:bg-[#1d4ed8] active:scale-[0.99] transition"
              >
                <Lock className="h-4 w-4" />
                Pay ₹499.00
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>

            {/* Security Badge */}
            <div className="mt-4 flex items-center justify-center gap-1.5 text-3xs text-slate-500">
              <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
              <span>Secured by Razorpay · 256-bit SSL encryption · Sandbox Mode</span>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}

import { useState } from 'react'
import { Sparkles, Check, ShieldCheck, Zap } from 'lucide-react'
import { Button, Modal } from './index'
import { createOrder, verifyPayment, simulateDummyPayment } from '../../api/paymentAPI'
import toast from 'react-hot-toast'
import { useAuth } from '../../context/AuthContext'
import RazorpayCheckoutSheet from './RazorpayCheckoutSheet'

const FEATURES = [
  'Unlimited AI mock interviews (bypass 3-round limit)',
  'Hard and adaptive difficulty interview modes',
  'Extended interview durations up to 90 minutes',
  'Resume-anchored scenario and technical questions',
  'Comprehensive diagnostic PDF report with metric citations',
  'AMCAT and technical aptitude practice tracks',
]

const loadRazorpayScript = () => {
  return new Promise((resolve) => {
    if (window.Razorpay) {
      resolve(true)
      return
    }
    const script = document.createElement('script')
    script.src = 'https://checkout.razorpay.com/v1/checkout.js'
    script.async = true
    script.onload = () => resolve(true)
    script.onerror = () => resolve(false)
    document.body.appendChild(script)
  })
}

export default function UpgradeModal({ isOpen, onClose }) {
  const [loading, setLoading] = useState(false)
  const [showCheckoutSheet, setShowCheckoutSheet] = useState(false)
  const [currentOrder, setCurrentOrder] = useState(null)
  const { user, setUser, refreshUser } = useAuth()

  const handleCheckoutSuccess = async (paymentResponse) => {
    try {
      const res = await simulateDummyPayment({
        orderId: paymentResponse.razorpay_order_id,
        paymentId: paymentResponse.razorpay_payment_id,
        signature: paymentResponse.razorpay_signature,
      })
      if (res.data?.success) {
        toast.success('Successfully upgraded to Pro! Unlimited mock interviews unlocked.')
        if (refreshUser) {
          await refreshUser()
        } else if (setUser) {
          setUser((prev) => ({ ...prev, plan: 'pro' }))
        }
        setShowCheckoutSheet(false)
        onClose()
      } else {
        toast.error(res.data?.message || 'Payment verification failed.')
      }
    } catch (err) {
      console.error('Payment verification error:', err)
      toast.error('Payment verification failed.')
    }
  }

  const handleUpgrade = async () => {
    setLoading(true)
    try {
      // 1. Request order from backend
      const { data: orderRes } = await createOrder()
      const order = orderRes.data
      setCurrentOrder(order)
      const keyId = orderRes.keyId || import.meta.env.VITE_RAZORPAY_KEY_ID || 'rzp_test_dummykey_intervusetu'
      const isDummy = Boolean(
        orderRes.isDummyMode ||
        keyId.includes('dummy') ||
        order?.id?.startsWith('order_dev_') ||
        order?.id?.startsWith('order_demo_')
      )

      if (isDummy) {
        // Open the interactive Razorpay Checkout Modal with Test Cards & UPI
        setLoading(false)
        setShowCheckoutSheet(true)
        return
      }

      // 2. If real live key, load Razorpay SDK
      const isLoaded = await loadRazorpayScript()
      if (!isLoaded || !window.Razorpay) {
        setLoading(false)
        setShowCheckoutSheet(true)
        return
      }

      if (!order || !order.id) {
        toast.error('Could not create payment order. Please try again.')
        setLoading(false)
        return
      }

      const options = {
        key: keyId,
        amount: order.amount, // 49900 paise
        currency: order.currency || 'INR',
        name: 'IntervuSetu',
        description: 'Candidate Pro Upgrade (₹499 One-time)',
        order_id: order.id,
        handler: async function (response) {
          try {
            // 3. Verify Payment on backend
            const verifyRes = await verifyPayment(response)

            if (verifyRes.data?.success) {
              toast.success('Successfully upgraded to Pro! Unlimited interviews unlocked.')
              if (refreshUser) {
                await refreshUser()
              } else if (setUser) {
                setUser((prev) => ({ ...prev, plan: 'pro' }))
              }
              onClose()
            } else {
              toast.error(verifyRes.data?.message || 'Payment verification failed.')
            }
          } catch (err) {
            console.error('Payment verification error:', err)
            toast.error(err.response?.data?.message || 'Payment verification failed.')
          } finally {
            setLoading(false)
          }
        },
        modal: {
          ondismiss: function () {
            setLoading(false)
            toast('Payment cancelled', { icon: 'ℹ️' })
          },
        },
        prefill: {
          name: user?.name || '',
          email: user?.email || '',
        },
        theme: {
          color: '#6366f1',
        },
      }

      const rzpInstance = new window.Razorpay(options)
      rzpInstance.on('payment.failed', function (resp) {
        setLoading(false)
        toast.error('Payment failed: ' + (resp.error?.description || 'Transaction unsuccessful'))
      })
      rzpInstance.open()
    } catch (err) {
      console.error('Error initiating payment:', err)
      toast.error(err.response?.data?.message || 'Error initiating payment order. Please try again.')
      setLoading(false)
    }
  }

  const isAlreadyPro = user?.plan === 'pro'

  return (
    <>
      <Modal
        open={isOpen && !showCheckoutSheet}
        onClose={onClose}
        title={isAlreadyPro ? "IntervuSetu Pro (Active)" : "Upgrade to IntervuSetu Pro"}
        description={
          isAlreadyPro
            ? "Your account currently has active Pro status. You can test and demonstrate the Razorpay payment checkout below."
            : "One-time upgrade to unlock unlimited mock interviews, adaptive pacing, and diagnostic reports."
        }
        footer={
          <>
            <Button variant="ghost" size="sm" onClick={onClose} disabled={loading}>
              {isAlreadyPro ? "Close" : "Maybe later"}
            </Button>
            <Button variant="primary" onClick={handleUpgrade} loading={loading} icon={<Sparkles className="h-4 w-4" />}>
              {isAlreadyPro ? "Test Razorpay Checkout (Demo)" : "Upgrade for ₹499"}
            </Button>
          </>
        }
      >
        <div className="mb-4 flex items-center gap-3">
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-accent-soft text-accent">
            <Sparkles className="h-5 w-5" aria-hidden />
          </span>
          <p className="t-xs text-muted">
            One-time payment of ₹499. No recurring subscriptions. Keep your complete interview history and unlocked features permanently.
          </p>
        </div>

        <div className="rounded-xl border border-hairline bg-inset p-4 sm:p-5">
          <p className="flex items-baseline gap-2">
            <span className="t-h1 text-2xl font-bold tabular-nums text-ink">₹499</span>
            <span className="rounded-full bg-accent-soft px-2.5 py-0.5 text-2xs font-bold uppercase tracking-wider text-accent">
              One-time Access
            </span>
            <span className="ml-auto inline-flex items-center gap-1 rounded-full border border-success/30 bg-success/10 px-2 py-0.5 text-3xs font-semibold text-success-500">
              <Zap className="h-3 w-3" aria-hidden /> Test Sandbox Ready
            </span>
          </p>

          <ul className="mt-4 space-y-2.5">
            {FEATURES.map((feature) => (
              <li key={feature} className="flex items-start gap-2.5 t-sm text-ink">
                <Check className="mt-0.5 h-4 w-4 shrink-0 text-success-500" aria-hidden />
                <span>{feature}</span>
              </li>
            ))}
          </ul>
        </div>

        <p className="mt-4 flex items-start gap-2 t-xs text-subtle">
          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-ink-subtle" aria-hidden />
          Encrypted transaction processed securely via Razorpay. Test cards and UPI demo simulator available.
        </p>
      </Modal>

      {/* Razorpay Interactive Checkout Modal */}
      <RazorpayCheckoutSheet
        isOpen={showCheckoutSheet}
        onClose={() => setShowCheckoutSheet(false)}
        order={currentOrder}
        user={user}
        onSuccess={handleCheckoutSuccess}
      />
    </>
  )
}


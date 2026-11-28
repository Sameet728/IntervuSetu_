import { useState } from 'react'
import { Sparkles, Check, ShieldCheck, Zap } from 'lucide-react'
import { Button, Modal } from './index'
import { createOrder, verifyPayment, simulateDummyPayment } from '../../api/paymentAPI'
import toast from 'react-hot-toast'
import { useAuth } from '../../context/AuthContext'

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
  const { user, setUser, refreshUser } = useAuth()

  const handleSimulatePayment = async (orderId) => {
    setLoading(true)
    const toastId = toast.loading('Processing Sandbox Demo Payment...')
    try {
      await new Promise((r) => setTimeout(r, 600))
      const res = await simulateDummyPayment({ orderId })
      if (res.data?.success) {
        toast.success('Demo Payment Successful! Successfully upgraded to Pro!', { id: toastId })
        if (refreshUser) {
          await refreshUser()
        } else if (setUser) {
          setUser((prev) => ({ ...prev, plan: 'pro' }))
        }
        onClose()
      } else {
        toast.error(res.data?.message || 'Payment simulation failed.', { id: toastId })
      }
    } catch (err) {
      console.error('Payment simulation error:', err)
      toast.error(err.response?.data?.message || 'Payment simulation error.', { id: toastId })
    } finally {
      setLoading(false)
    }
  }

  const handleUpgrade = async () => {
    // Prevent duplicate purchases if already Pro
    if (user?.plan === 'pro') {
      toast.success('Your account already has active Pro status!')
      onClose()
      return
    }

    setLoading(true)
    try {
      // 1. Request order from backend
      const { data: orderRes } = await createOrder()
      const order = orderRes.data
      const keyId = orderRes.keyId || import.meta.env.VITE_RAZORPAY_KEY_ID || 'rzp_test_dummykey_intervusetu'
      const isDummy = Boolean(
        orderRes.isDummyMode ||
        keyId.includes('dummy') ||
        order?.id?.startsWith('order_dev_') ||
        order?.id?.startsWith('order_demo_')
      )

      if (isDummy) {
        // Direct sandbox simulation for testing / demo keys
        await handleSimulatePayment(order?.id)
        return
      }

      // 2. Ensure Razorpay SDK is loaded for real live keys
      const isLoaded = await loadRazorpayScript()
      if (!isLoaded || !window.Razorpay) {
        // Fallback to sandbox test simulation if CDN blocked
        await handleSimulatePayment(order?.id)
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
              
              // Refresh user in auth context from database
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

  return (
    <Modal
      open={isOpen}
      onClose={onClose}
      title="Upgrade to IntervuSetu Pro"
      description="One-time upgrade to unlock unlimited mock interviews, adaptive pacing, and diagnostic reports."
      footer={
        <>
          <Button variant="ghost" size="sm" onClick={onClose} disabled={loading}>
            Maybe later
          </Button>
          <Button variant="primary" onClick={handleUpgrade} loading={loading} icon={<Sparkles className="h-4 w-4" />}>
            Upgrade for ₹499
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
        Encrypted transaction processed securely via Razorpay. We never store credit card or payment details.
      </p>
    </Modal>
  )
}

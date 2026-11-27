import { Toaster } from 'react-hot-toast'
import { Check, AlertTriangle, Info, Loader2 } from 'lucide-react'

/* One icon vocabulary for every transient message: a tinted status tile in
   place of the stock circle, sized to the first line of the message. */
function StatusIcon({ tone, children }) {
  return (
    <span className={`app-toast-icon app-toast-icon--${tone}`} aria-hidden="true">
      {children}
    </span>
  )
}

const SUCCESS_ICON = (
  <StatusIcon tone="success">
    <Check size={14} strokeWidth={3} />
  </StatusIcon>
)

const ERROR_ICON = (
  <StatusIcon tone="error">
    <AlertTriangle size={14} strokeWidth={2.4} />
  </StatusIcon>
)

const LOADING_ICON = (
  <StatusIcon tone="loading">
    <Loader2 size={14} strokeWidth={2.4} className="app-toast-spinner" />
  </StatusIcon>
)

const INFO_ICON = (
  <StatusIcon tone="info">
    <Info size={14} strokeWidth={2.4} />
  </StatusIcon>
)

export default function AppToaster() {
  return (
    <Toaster
      position="top-right"
      gutter={10}
      containerClassName="app-toaster"
      toastOptions={{
        className: 'app-toast',
        success: {
          className: 'app-toast app-toast--success',
          icon: SUCCESS_ICON,
        },
        error: {
          className: 'app-toast app-toast--error',
          icon: ERROR_ICON,
          ariaProps: { role: 'alert', 'aria-live': 'assertive' },
        },
        loading: {
          className: 'app-toast app-toast--loading',
          icon: LOADING_ICON,
        },
        blank: {
          className: 'app-toast app-toast--info',
          icon: INFO_ICON,
        },
      }}
    />
  )
}

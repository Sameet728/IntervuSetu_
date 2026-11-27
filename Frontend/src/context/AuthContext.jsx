import { createContext, useContext, useState, useEffect, useCallback } from 'react'
import { loginUser, registerUser, getMe } from '../api/authAPI'

const AuthContext = createContext(null)
export const useAuth = () => useContext(AuthContext)

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => {
    const token = localStorage.getItem('token')
    const cached = localStorage.getItem('user')
    if (!token || token === 'demo-token') return null
    try {
      return cached ? JSON.parse(cached) : null
    } catch {
      return null
    }
  })
  const [loading, setLoading] = useState(true)

  // Rehydrate on mount
  useEffect(() => {
    const token = localStorage.getItem('token')
    if (!token || token === 'demo-token') {
      localStorage.removeItem('token')
      localStorage.removeItem('user')
      setUser(null)
      setLoading(false)
      return
    }

    getMe()
      .then((res) => {
        if (res.data?.user) {
          setUser(res.data.user)
          localStorage.setItem('user', JSON.stringify(res.data.user))
        } else {
          localStorage.removeItem('token')
          localStorage.removeItem('user')
          setUser(null)
        }
      })
      .catch(() => {
        localStorage.removeItem('token')
        localStorage.removeItem('user')
        setUser(null)
      })
      .finally(() => {
        setLoading(false)
      })
  }, [])

  const login = async (email, password) => {
    const res = await loginUser({ email, password })
    const { token, user: loggedUser } = res.data
    localStorage.setItem('token', token)
    localStorage.setItem('user', JSON.stringify(loggedUser))
    setUser(loggedUser)
    return loggedUser
  }

  const register = async (name, email, password) => {
    const res = await registerUser({ name, email, password })
    return res.data
  }

  const verifyOtp = async (email, otp) => {
    const { verifySignup } = await import('../api/authAPI')
    const res = await verifySignup({ email, otp })
    const { token, user: verifiedUser } = res.data
    localStorage.setItem('token', token)
    localStorage.setItem('user', JSON.stringify(verifiedUser))
    setUser(verifiedUser)
    return verifiedUser
  }

  const logout = useCallback(() => {
    localStorage.removeItem('token')
    localStorage.removeItem('user')
    setUser(null)
  }, [])

  return (
    <AuthContext.Provider value={{ user, loading, login, register, verifyOtp, logout }}>
      {children}
    </AuthContext.Provider>
  )
}

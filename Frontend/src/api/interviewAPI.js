import api from './axios'

export const createInterview       = (data)       => api.post('/interviews/create', data)
export const getMyInterviews       = (params)     => api.get('/interviews', { params })
export const getInterview          = (id)         => api.get(`/interviews/${id}`)
export const getTranscript         = (id)         => api.get(`/interviews/${id}/transcript`)
export const submitInterview       = (id)         => api.post(`/interviews/${id}/submit`)
export const deleteInterview       = (id)         => api.delete(`/interviews/${id}`)
export const getPrebuiltInterviews = ()           => api.get('/interviews/prebuilt')
export const startPrebuiltInterview= (id)         => api.post(`/interviews/prebuilt/${id}/start`)

export const extractResume = (file) => {
  const body = new FormData()
  body.append('resume', file)
  return api.post('/interviews/resume/extract', body, {
    headers: { 'Content-Type': 'multipart/form-data' },
    timeout: 120000,
  })
}

export const getSetupQuestions = (data) => api.post('/interviews/setup-questions', data)

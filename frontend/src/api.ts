export type User = { id: string; name: string; email: string; role: 'ADMIN' | 'USER' | 'admin' | 'user' }
export type EventItem = {
  id: string
  eventCode: string
  name: string
  venue: string
  category: string
  startsAt: string
  ticketPrice: number | string
  seatsAvailable: number
}
export type Booking = {
  id: string
  eventId: string
  event?: EventItem
  tickets: number
  totalPrice: number | string
  bookedAt: string
  status: 'confirmed' | 'cancelled'
}

const API_URL = import.meta.env.VITE_API_URL ?? 'http://localhost:3001/api'

async function request<T>(path: string, token?: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${API_URL}${path}`, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...init?.headers,
    },
  })
  const payload = await response.json().catch(() => ({})) as Record<string, unknown>
  if (!response.ok) {
    const message = payload.error ?? payload.message
    throw new Error(typeof message === 'string' ? message : `Request failed (${response.status})`)
  }
  return payload as T
}

function listFrom<T>(payload: T[] | Record<string, unknown>, key: string): T[] {
  if (Array.isArray(payload)) return payload
  const list = payload[key]
  return Array.isArray(list) ? list as T[] : []
}

export const api = {
  async login(email: string, password: string) {
    return request<{ token: string; user: User }>('/auth/login', undefined, {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    })
  },
  async register(name: string, email: string, password: string) {
    return request<{ token: string; user: User }>('/auth/register', undefined, {
      method: 'POST',
      body: JSON.stringify({ name, email, password }),
    })
  },
  async events(token: string | undefined, filters: URLSearchParams) {
    const query = filters.toString()
    const payload = await request<EventItem[] | Record<string, unknown>>(`/events${query ? `/search?${query}` : ''}`, token)
    return listFrom<EventItem>(payload, 'events')
  },
  async bookings(token: string) {
    const payload = await request<Array<Omit<Booking, 'status'> & { status: string }> | Record<string, unknown>>('/bookings/me', token)
    return listFrom<Omit<Booking, 'status'> & { status: string }>(payload, 'bookings').map((booking) => {
      if (booking.status === 'BOOKED' || booking.status === 'confirmed') {
        return { ...booking, status: 'confirmed' as const }
      }
      if (booking.status === 'CANCELLED' || booking.status === 'cancelled') {
        return { ...booking, status: 'cancelled' as const }
      }
      throw new Error(`Unexpected booking status: ${booking.status}`)
    })
  },
  async book(token: string, eventId: string, tickets: number) {
    return request<Booking | { booking: Booking }>(`/events/${eventId}/book`, token, {
      method: 'POST',
      body: JSON.stringify({ tickets }),
    })
  },
  async cancel(token: string, bookingId: string) {
    return request(`/bookings/${bookingId}/cancel`, token, { method: 'POST' })
  },
  async saveEvent(token: string, event: Partial<EventItem>, id?: string) {
    return request(`/events${id ? `/${id}` : ''}`, token, {
      method: id ? 'PUT' : 'POST',
      body: JSON.stringify(event),
    })
  },
  async deleteEvent(token: string, id: string) {
    return request(`/events/${id}`, token, { method: 'DELETE' })
  },
  async addSeats(token: string, id: string, seats: number) {
    return request(`/events/${id}/add-seats`, token, {
      method: 'POST',
      body: JSON.stringify({ seats }),
    })
  },
}

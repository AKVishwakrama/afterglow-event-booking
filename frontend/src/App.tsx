import { FormEvent, useCallback, useEffect, useMemo, useState } from 'react'
import {
  ArrowDownRight, ArrowRight, ArrowUpRight, CalendarDays, Check, ChevronDown, CircleUserRound,
  Clock3, Compass, LoaderCircle, LogOut, MapPin, Menu, Plus, Search, ShieldCheck, Sparkles,
  Ticket, TicketCheck, X,
} from 'lucide-react'
import { api, Booking, EventItem, User } from './api'

type View = 'discover' | 'bookings'
type AuthMode = 'login' | 'register'
type EventForm = {
  eventCode: string; name: string; venue: string; category: string
  startsAt: string; ticketPrice: string; seatsAvailable: string
}

const emptyEvent: EventForm = {
  eventCode: '', name: '', venue: '', category: 'concert', startsAt: '', ticketPrice: '', seatsAvailable: '',
}
const isAdmin = (user: User | null) => user?.role.toLowerCase() === 'admin'
const money = (value: number | string) => new Intl.NumberFormat('en-IN', {
  style: 'currency', currency: 'INR', maximumFractionDigits: 0,
}).format(Number(value))
const prettyDate = (value: string) => new Intl.DateTimeFormat('en-IN', {
  weekday: 'short', day: '2-digit', month: 'short', year: 'numeric',
}).format(new Date(value))
const prettyTime = (value: string) => new Intl.DateTimeFormat('en-IN', {
  hour: 'numeric', minute: '2-digit',
}).format(new Date(value))
const hasStarted = (value: string) => new Date(value).getTime() <= Date.now()
const localDateTimeValue = (value: string) => {
  const date = new Date(value)
  const pad = (part: number) => String(part).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`
}
const imageFor = (category: string) => {
  const lookup: Record<string, string> = {
    concert: 'photo-1501386761578-eac5c94b800a',
    conference: 'photo-1540575467063-178a50c2df87',
    sports: 'photo-1461896836934-ffe607ba8211',
    theatre: 'photo-1507676184212-d03ab07a01bf',
  }
  return `https://images.unsplash.com/${lookup[category.toLowerCase()] ?? lookup.concert}?auto=format&fit=crop&w=1000&q=85`
}

function App() {
  const [user, setUser] = useState<User | null>(() => {
    const saved = localStorage.getItem('afterglow-user')
    return saved ? JSON.parse(saved) as User : null
  })
  const [token, setToken] = useState(() => localStorage.getItem('afterglow-token') ?? '')
  const [view, setView] = useState<View>('discover')
  const [events, setEvents] = useState<EventItem[]>([])
  const [bookings, setBookings] = useState<Booking[]>([])
  const [query, setQuery] = useState('')
  const [venue, setVenue] = useState('')
  const [category, setCategory] = useState('')
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo] = useState('')
  const [priceMin, setPriceMin] = useState('')
  const [priceMax, setPriceMax] = useState('')
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [authMode, setAuthMode] = useState<AuthMode | null>(null)
  const [selectedEvent, setSelectedEvent] = useState<EventItem | null>(null)
  const [ticketCount, setTicketCount] = useState(1)
  const [editingEvent, setEditingEvent] = useState<EventItem | null | undefined>(undefined)
  const [eventForm, setEventForm] = useState<EventForm>(emptyEvent)
  const [seatEvent, setSeatEvent] = useState<EventItem | null>(null)
  const [seatCount, setSeatCount] = useState('')
  const [mobileMenu, setMobileMenu] = useState(false)

  const loadEvents = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const filters = new URLSearchParams()
      if (query.trim()) filters.set('name', query.trim())
      if (venue.trim()) filters.set('venue', venue.trim())
      if (category) filters.set('category', category)
      if (dateFrom) filters.set('fromDate', dateFrom)
      if (dateTo) filters.set('toDate', dateTo)
      if (priceMin) filters.set('minPrice', priceMin)
      if (priceMax) filters.set('maxPrice', priceMax)
      setEvents(await api.events(token || undefined, filters))
    } catch (issue) {
      setError(issue instanceof Error ? issue.message : 'Could not load events.')
    } finally {
      setLoading(false)
    }
  }, [category, dateFrom, dateTo, priceMax, priceMin, query, token, venue])

  const loadBookings = useCallback(async () => {
    if (!token) {
      setBookings([])
      return
    }
    try {
      setBookings(await api.bookings(token))
    } catch (issue) {
      setError(issue instanceof Error ? issue.message : 'Could not load your bookings.')
    }
  }, [token])

  useEffect(() => { void loadEvents() }, [loadEvents])
  useEffect(() => { void loadBookings() }, [loadBookings])
  useEffect(() => {
    if (!notice) return
    const timer = window.setTimeout(() => setNotice(''), 3600)
    return () => window.clearTimeout(timer)
  }, [notice])

  const featuredEvent = useMemo(() => events.find((event) => !hasStarted(event.startsAt)), [events])
  const upcomingEvents = useMemo(() => events.filter((event) => event.id !== featuredEvent?.id), [events, featuredEvent])

  function setSession(session: { token: string; user: User }) {
    localStorage.setItem('afterglow-token', session.token)
    localStorage.setItem('afterglow-user', JSON.stringify(session.user))
    setToken(session.token)
    setUser(session.user)
    setAuthMode(null)
    setNotice(`You're in, ${session.user.name.split(' ')[0]}. Let the good nights begin.`)
  }

  function signOut() {
    localStorage.removeItem('afterglow-token')
    localStorage.removeItem('afterglow-user')
    setToken('')
    setUser(null)
    setBookings([])
    setView('discover')
    setNotice('You have been signed out.')
  }

  async function submitAuth(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setBusy(true)
    setError('')
    const data = new FormData(event.currentTarget)
    try {
      const session = authMode === 'register'
        ? await api.register(String(data.get('name')), String(data.get('email')), String(data.get('password')))
        : await api.login(String(data.get('email')), String(data.get('password')))
      setSession(session)
    } catch (issue) {
      setError(issue instanceof Error ? issue.message : 'We could not authenticate you.')
    } finally {
      setBusy(false)
    }
  }

  async function confirmBooking(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!selectedEvent) return
    if (!token) {
      setSelectedEvent(null)
      setAuthMode('login')
      return
    }
    setBusy(true)
    setError('')
    try {
      await api.book(token, selectedEvent.id, ticketCount)
      setSelectedEvent(null)
      setTicketCount(1)
      setNotice('Booked. Your next great story is on the calendar.')
      await Promise.all([loadEvents(), loadBookings()])
    } catch (issue) {
      setError(issue instanceof Error ? issue.message : 'Your booking could not be completed.')
    } finally {
      setBusy(false)
    }
  }

  async function cancelBooking(booking: Booking) {
    if (!token || !window.confirm('Cancel this booking? The tickets will return to the event.')) return
    setBusy(true)
    setError('')
    try {
      await api.cancel(token, booking.id)
      setNotice('Booking cancelled. Your tickets have been returned.')
      await Promise.all([loadEvents(), loadBookings()])
    } catch (issue) {
      setError(issue instanceof Error ? issue.message : 'This booking could not be cancelled.')
    } finally {
      setBusy(false)
    }
  }

  function openEventEditor(event?: EventItem) {
    setEditingEvent(event ?? null)
    setEventForm(event ? {
      eventCode: event.eventCode,
      name: event.name,
      venue: event.venue,
      category: event.category.toLowerCase(),
      startsAt: localDateTimeValue(event.startsAt),
      ticketPrice: String(event.ticketPrice),
      seatsAvailable: String(event.seatsAvailable),
    } : emptyEvent)
    setError('')
  }

  async function submitEvent(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!token) return
    setBusy(true)
    setError('')
    try {
      const body = {
        ...eventForm,
        startsAt: new Date(eventForm.startsAt).toISOString(),
        ticketPrice: Number(eventForm.ticketPrice),
        seatsAvailable: Number(eventForm.seatsAvailable),
      }
      await api.saveEvent(token, body, editingEvent?.id)
      setEditingEvent(undefined)
      setNotice(editingEvent ? 'Event details updated.' : 'Your event is live.')
      await loadEvents()
    } catch (issue) {
      setError(issue instanceof Error ? issue.message : 'The event could not be saved.')
    } finally {
      setBusy(false)
    }
  }

  async function removeEvent(event: EventItem) {
    if (!token || !window.confirm(`Permanently remove "${event.name}"?`)) return
    setBusy(true)
    setError('')
    try {
      await api.deleteEvent(token, event.id)
      setNotice('Event removed.')
      await loadEvents()
    } catch (issue) {
      setError(issue instanceof Error ? issue.message : 'The event could not be deleted.')
    } finally {
      setBusy(false)
    }
  }

  async function submitSeats(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!token || !seatEvent) return
    setBusy(true)
    setError('')
    try {
      await api.addSeats(token, seatEvent.id, Number(seatCount))
      setSeatEvent(null)
      setSeatCount('')
      setNotice('Capacity expanded. More people can join the moment.')
      await loadEvents()
    } catch (issue) {
      setError(issue instanceof Error ? issue.message : 'Seats could not be added.')
    } finally {
      setBusy(false)
    }
  }

  const handleSearch = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    void loadEvents()
  }

  return (
    <div className="app-shell">
      <header className="site-header">
        <a className="brand" href="#" onClick={() => { setView('discover'); window.scrollTo({ top: 0, behavior: 'smooth' }) }} aria-label="Afterglow home">
          <span className="brand-mark"><Sparkles size={17} strokeWidth={2.2} /></span>
          <span>afterglow<span className="brand-period">.</span></span>
        </a>
        <button className="mobile-menu-toggle" onClick={() => setMobileMenu(!mobileMenu)} aria-label="Toggle navigation">
          {mobileMenu ? <X size={20} /> : <Menu size={20} />}
        </button>
        <nav className={`main-nav ${mobileMenu ? 'nav-open' : ''}`} aria-label="Main navigation">
          <button className={`nav-link ${view === 'discover' ? 'active' : ''}`} onClick={() => { setView('discover'); setMobileMenu(false) }}>
            Discover
          </button>
          <button className={`nav-link ${view === 'bookings' ? 'active' : ''}`} onClick={() => { setView('bookings'); setMobileMenu(false) }}>
            My tickets
          </button>
          {isAdmin(user) && <span className="admin-indicator"><ShieldCheck size={14} /> Studio</span>}
        </nav>
        <div className="header-account">
          {user ? (
            <>
              <span className="account-name"><CircleUserRound size={17} /> {user.name.split(' ')[0]}</span>
              <button className="icon-button" onClick={signOut} aria-label="Sign out" title="Sign out"><LogOut size={17} /></button>
            </>
          ) : (
            <>
              <button className="text-button" onClick={() => { setError(''); setAuthMode('login') }}>Log in</button>
              <button className="button button-dark header-cta" onClick={() => { setError(''); setAuthMode('register') }}>Get started <ArrowUpRight size={15} /></button>
            </>
          )}
        </div>
      </header>

      <main>
        {view === 'discover' ? (
          <>
            <section className="hero-section">
              <div className="hero-orbit orbit-one" />
              <div className="hero-orbit orbit-two" />
              <div className="hero-copy">
                <div className="eyebrow"><span className="eyebrow-dot" /> GOOD THINGS HAPPEN IRL</div>
                <h1>Make room<br />for <span className="serif-accent">a little</span><br />wonder<span className="hero-period">.</span></h1>
                <p className="hero-description">The best stories start somewhere. Find the live music, big ideas and unforgettable nights worth showing up for.</p>
                <button className="button button-lime hero-button" onClick={() => document.getElementById('discover')?.scrollIntoView({ behavior: 'smooth' })}>
                  Find your next moment <ArrowDownRight size={17} />
                </button>
                <div className="hero-footnote"><span className="tiny-spark">✳</span> Curated for the curious</div>
              </div>
              <div className="hero-art">
                <div className="hero-image-frame">
                  <img src="https://images.unsplash.com/photo-1459749411175-04bf5292ceea?auto=format&fit=crop&w=1200&q=90" alt="Crowd enjoying a live performance under concert lights" />
                  <div className="image-grain" />
                  <div className="hero-image-label"><span className="live-dot" /> LIVE YOUR WAY</div>
                </div>
                <div className="floating-note note-top"><span className="note-star">✳</span><span>Less scrolling.<br /><b>More stories.</b></span></div>
                <div className="floating-note note-bottom"><span className="avatar-stack"><i>J</i><i>A</i><i>M</i></span><span>Good nights are<br /><b>better together</b></span></div>
                <div className="hero-side-caption">YOUR CITY, AFTER HOURS <span>↗</span></div>
              </div>
              <div className="hero-bottom-line"><span>01 — 04</span><span className="line" /><span>THE CITY IS YOURS</span></div>
            </section>

            <section className="discovery-section" id="discover">
              <div className="section-topline"><span>THE GOOD STUFF</span><span>SCROLL LESS. FEEL MORE.</span></div>
              <div className="section-heading-row">
                <div>
                  <p className="eyebrow eyebrow-dark">OUT THERE, WAITING</p>
                  <h2>Find your <span className="serif-accent">kind</span><br className="mobile-break" /> of night<span className="hero-period">.</span></h2>
                </div>
                <p className="section-intro">Little plans turn into big memories.<br />Start with something happening soon.</p>
              </div>

              <form className="search-panel" onSubmit={handleSearch}>
                <label className="search-main">
                  <Search size={19} />
                  <span className="sr-only">Search events</span>
                  <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="An artist, an idea, a feeling..." />
                </label>
                <label className="filter-field venue-filter">
                  <span>WHERE</span>
                  <input value={venue} onChange={(e) => setVenue(e.target.value)} placeholder="Any venue" aria-label="Filter by venue" />
                </label>
                <label className="filter-field">
                  <span>WHAT'S YOUR VIBE?</span>
                  <select value={category} onChange={(e) => setCategory(e.target.value)}>
                    <option value="">All experiences</option>
                    <option value="concert">Live music</option>
                    <option value="conference">Ideas & talks</option>
                    <option value="sports">Sports</option>
                    <option value="theatre">Theatre</option>
                  </select>
                  <ChevronDown size={14} />
                </label>
                <label className="filter-field date-filter">
                  <span>FROM</span>
                  <input type="date" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} aria-label="Start date" />
                </label>
                <label className="filter-field date-filter">
                  <span>TO</span>
                  <input type="date" value={dateTo} onChange={(e) => setDateTo(e.target.value)} aria-label="End date" />
                </label>
                <div className="filter-field price-filter">
                  <span>PRICE RANGE</span>
                  <div className="price-range">
                    <input type="number" min="0" placeholder="Min" value={priceMin} onChange={(e) => setPriceMin(e.target.value)} aria-label="Minimum ticket price" />
                    <i>–</i>
                    <input type="number" min="0" placeholder="Max" value={priceMax} onChange={(e) => setPriceMax(e.target.value)} aria-label="Maximum ticket price" />
                  </div>
                </div>
                <button type="submit" className="search-submit" aria-label="Search"><ArrowRight size={20} /></button>
              </form>

              {error && <div className="error-banner" role="alert"><span>{error}</span><button onClick={() => setError('')} aria-label="Dismiss error"><X size={16} /></button></div>}

              {featuredEvent && <div className="featured-label"><span className="featured-label-line" /> THIS ONE'S CALLING <span className="featured-label-line" /></div>}
              {loading ? (
                <div className="loading-state"><LoaderCircle className="spin" size={26} /><span>Finding your next moment...</span></div>
              ) : events.length === 0 ? (
                <div className="empty-state"><span className="empty-icon"><Compass size={27} /></span><h3>No plans just yet.</h3><p>Try a different search. Your next favorite night is out there.</p><button className="text-button" onClick={() => { setQuery(''); setVenue(''); setCategory(''); setDateFrom(''); setDateTo(''); setPriceMin(''); setPriceMax(''); }}>Clear filters <ArrowRight size={15} /></button>{isAdmin(user) && <div><button className="button button-dark add-event-button" onClick={() => openEventEditor()}><Plus size={17} /> Create an event</button></div>}</div>
              ) : (
                <>
                  {featuredEvent && <EventFeature event={featuredEvent} admin={isAdmin(user)} onBook={() => { setError(''); setSelectedEvent(featuredEvent) }} onEdit={() => openEventEditor(featuredEvent)} onDelete={() => void removeEvent(featuredEvent)} onSeats={() => setSeatEvent(featuredEvent)} />}
                  <div className="events-heading">
                    <div><p className="eyebrow eyebrow-dark">MORE TO LOOK FORWARD TO</p><h3>Coming up <span className="serif-accent">soon</span></h3></div>
                    <span className="event-count">{upcomingEvents.length} {upcomingEvents.length === 1 ? 'moment' : 'moments'}</span>
                  </div>
                  <div className="event-grid">
                    {upcomingEvents.map((event, index) => <EventCard key={event.id} event={event} index={index} admin={isAdmin(user)} onBook={() => { setError(''); setSelectedEvent(event) }} onEdit={() => openEventEditor(event)} onDelete={() => void removeEvent(event)} onSeats={() => setSeatEvent(event)} />)}
                  </div>
                  {isAdmin(user) && <button className="button button-dark add-event-button" onClick={() => openEventEditor()}><Plus size={17} /> Create an event</button>}
                </>
              )}
              <div className="discovery-footer"><span>MADE FOR THE MOMENTS THAT STAY WITH YOU</span><span>✳ AFTERGLOW</span></div>
            </section>
          </>
        ) : (
          <section className="bookings-section">
            <div className="section-topline"><span>YOUR LITTLE BLACK BOOK</span><span>GOOD PLANS, ALL IN ONE PLACE</span></div>
            <div className="bookings-title"><p className="eyebrow eyebrow-dark">THE NIGHTS YOU SAID YES TO</p><h1>Your <span className="serif-accent">moments</span><br />are waiting<span className="hero-period">.</span></h1><p>Every ticket is a story that hasn't happened yet.</p></div>
            {!user ? (
              <div className="empty-state booking-login"><span className="empty-icon"><Ticket size={27} /></span><h3>Your next night out starts here.</h3><p>Log in to find your tickets and keep all your plans together.</p><button className="button button-dark" onClick={() => setAuthMode('login')}>Log in to your account <ArrowRight size={16} /></button></div>
            ) : bookings.length === 0 ? (
              <div className="empty-state booking-login"><span className="empty-icon"><Ticket size={27} /></span><h3>No tickets in your pocket. Yet.</h3><p>There's something wonderful happening. Go find it.</p><button className="button button-dark" onClick={() => setView('discover')}>Explore what's on <ArrowRight size={16} /></button></div>
            ) : (
              <div className="booking-list">
                {bookings.map((booking) => {
                  const event = booking.event ?? events.find((item) => item.id === booking.eventId)
                  const cancellable = booking.status === 'confirmed' && Boolean(event) && !hasStarted(event!.startsAt)
                  return (
                    <article className={`booking-ticket ${booking.status}`} key={booking.id}>
                      <div className="ticket-date"><span>{event ? new Date(event.startsAt).toLocaleDateString('en-IN', { month: 'short' }).toUpperCase() : 'TBA'}</span><b>{event ? new Date(event.startsAt).getDate() : '—'}</b><small>{event ? new Date(event.startsAt).getFullYear() : ''}</small></div>
                      <div className="ticket-main">
                        <div className="ticket-category">{event?.category ?? 'EVENT'} <span className={`status-pill ${booking.status}`}>{booking.status}</span></div>
                        <h3>{event?.name ?? 'Your event'}</h3>
                        <div className="ticket-meta"><span><MapPin size={14} /> {event?.venue ?? 'Venue details'}</span><span><TicketCheck size={14} /> {booking.tickets} {booking.tickets === 1 ? 'ticket' : 'tickets'}</span><span>{money(booking.totalPrice)} total</span></div>
                      </div>
                      <div className="ticket-action">{cancellable && <button className="cancel-button" disabled={busy} onClick={() => void cancelBooking(booking)}>Cancel booking <X size={14} /></button>}{booking.status === 'cancelled' && <span className="cancelled-label">Cancelled</span>}</div>
                      <div className="ticket-perforation" />
                    </article>
                  )
                })}
              </div>
            )}
            <button className="back-discover" onClick={() => setView('discover')}><ArrowRight size={15} /> BACK TO DISCOVER</button>
          </section>
        )}
      </main>

      <footer className="site-footer">
        <a className="brand footer-brand" href="#" onClick={() => { setView('discover'); window.scrollTo({ top: 0, behavior: 'smooth' }) }}><span className="brand-mark"><Sparkles size={15} /></span><span>afterglow<span className="brand-period">.</span></span></a>
        <span>GOOD NIGHTS AREN'T ACCIDENTAL.</span>
        <span>MADE FOR THE MOMENTS THAT MATTER <span className="footer-star">✳</span></span>
      </footer>

      {notice && <div className="toast" role="status"><span className="toast-icon"><Check size={14} /></span>{notice}<button onClick={() => setNotice('')} aria-label="Dismiss notification"><X size={14} /></button></div>}

      {authMode && <Modal onClose={() => { setAuthMode(null); setError('') }} labelledBy="auth-title">
        <div className="modal-eyebrow"><Sparkles size={14} /> YOUR NEXT CHAPTER</div>
        <h2 id="auth-title">{authMode === 'login' ? <>Good to <span className="serif-accent">see you.</span></> : <>Come on <span className="serif-accent">in.</span></>}</h2>
        <p className="modal-description">{authMode === 'login' ? 'Your next great night is just a sign-in away.' : 'Make an account. Make a little more room for wonder.'}</p>
        <form className="modal-form" onSubmit={(event) => void submitAuth(event)}>
          {authMode === 'register' && <label>Your name<input name="name" autoComplete="name" minLength={2} placeholder="What should we call you?" required /></label>}
          <label>Email address<input name="email" type="email" autoComplete="email" placeholder="you@example.com" required /></label>
          <label>Password<input name="password" type="password" autoComplete={authMode === 'login' ? 'current-password' : 'new-password'} minLength={8} placeholder="At least 8 characters" required /></label>
          {error && <p className="form-error" role="alert">{error}</p>}
          <button className="button button-dark modal-submit" disabled={busy}>{busy ? <LoaderCircle size={17} className="spin" /> : authMode === 'login' ? 'Log in' : 'Create my account'} <ArrowRight size={16} /></button>
        </form>
        <p className="auth-switch">{authMode === 'login' ? 'New around here?' : 'Already part of the afterglow?'} <button onClick={() => { setError(''); setAuthMode(authMode === 'login' ? 'register' : 'login') }}>{authMode === 'login' ? 'Create an account' : 'Log in'}</button></p>
      </Modal>}

      {selectedEvent && <Modal onClose={() => setSelectedEvent(null)} labelledBy="book-title">
        <div className="modal-eyebrow"><Ticket size={14} /> SAVE YOUR SEAT</div>
        <h2 id="book-title">Make it <span className="serif-accent">a date.</span></h2>
        <p className="modal-description">A little more of what makes life feel like life.</p>
        <div className="booking-event-preview">
          <img src={imageFor(selectedEvent.category)} alt="" />
          <div><b>{selectedEvent.name}</b><span>{prettyDate(selectedEvent.startsAt)} · {selectedEvent.venue}</span><strong>{money(selectedEvent.ticketPrice)} <small>/ ticket</small></strong></div>
        </div>
        {!token && <p className="login-prompt">You'll need an account to finish checking out.</p>}
        <form className="modal-form" onSubmit={(event) => void confirmBooking(event)}>
          <label>How many tickets?<input type="number" min="1" max={selectedEvent.seatsAvailable} value={ticketCount} onChange={(event) => setTicketCount(Number(event.target.value))} required /></label>
          <div className="booking-total"><span>Total today</span><b>{money(Number(selectedEvent.ticketPrice) * ticketCount)}</b></div>
          {error && <p className="form-error" role="alert">{error}</p>}
          <button className="button button-dark modal-submit" disabled={busy || selectedEvent.seatsAvailable < 1}>{busy ? <LoaderCircle size={17} className="spin" /> : token ? 'Book my tickets' : 'Log in to continue'} <ArrowRight size={16} /></button>
        </form>
      </Modal>}

      {editingEvent !== undefined && <Modal onClose={() => { setEditingEvent(undefined); setError('') }} labelledBy="event-title" wide>
        <div className="modal-eyebrow"><Sparkles size={14} /> THE GOOD STUFF STARTS HERE</div>
        <h2 id="event-title">{editingEvent ? <>Shape the <span className="serif-accent">details.</span></> : <>Make a little <span className="serif-accent">magic.</span></>}</h2>
        <p className="modal-description">Put something wonderful on the calendar.</p>
        <form className="modal-form event-form" onSubmit={(event) => void submitEvent(event)}>
          <label>Event name<input value={eventForm.name} onChange={(e) => setEventForm({ ...eventForm, name: e.target.value })} minLength={2} required placeholder="A night to remember" /></label>
          <label>Event code<input value={eventForm.eventCode} onChange={(e) => setEventForm({ ...eventForm, eventCode: e.target.value })} required placeholder="AFTERGLOW-001" /></label>
          <label>Venue<input value={eventForm.venue} onChange={(e) => setEventForm({ ...eventForm, venue: e.target.value })} required placeholder="Where the magic happens" /></label>
          <label>Category<select value={eventForm.category} onChange={(e) => setEventForm({ ...eventForm, category: e.target.value })}><option value="concert">Concert</option><option value="conference">Conference</option><option value="sports">Sports</option><option value="theatre">Theatre</option></select></label>
          <label>Date & time<input type="datetime-local" value={eventForm.startsAt} onChange={(e) => setEventForm({ ...eventForm, startsAt: e.target.value })} required /></label>
          <label>Ticket price (INR)<input type="number" min="0" step="0.01" value={eventForm.ticketPrice} onChange={(e) => setEventForm({ ...eventForm, ticketPrice: e.target.value })} required placeholder="1200" /></label>
          <label>Seats available<input type="number" min="0" step="1" value={eventForm.seatsAvailable} onChange={(e) => setEventForm({ ...eventForm, seatsAvailable: e.target.value })} required placeholder="120" /></label>
          {error && <p className="form-error form-span" role="alert">{error}</p>}
          <button className="button button-dark modal-submit form-span" disabled={busy}>{busy ? <LoaderCircle size={17} className="spin" /> : editingEvent ? 'Save changes' : 'Publish event'} <ArrowRight size={16} /></button>
        </form>
      </Modal>}

      {seatEvent && <Modal onClose={() => setSeatEvent(null)} labelledBy="seats-title">
        <div className="modal-eyebrow"><TicketCheck size={14} /> A LITTLE MORE ROOM</div>
        <h2 id="seats-title">Let more people <span className="serif-accent">in.</span></h2>
        <p className="modal-description">Add capacity for {seatEvent.name}.</p>
        <form className="modal-form" onSubmit={(event) => void submitSeats(event)}>
          <label>Number of seats to add<input type="number" min="1" step="1" value={seatCount} onChange={(e) => setSeatCount(e.target.value)} required placeholder="50" /></label>
          {error && <p className="form-error" role="alert">{error}</p>}
          <button className="button button-dark modal-submit" disabled={busy}>{busy ? <LoaderCircle size={17} className="spin" /> : 'Add seats'} <ArrowRight size={16} /></button>
        </form>
      </Modal>}
    </div>
  )
}

function EventFeature({ event, admin, onBook, onEdit, onDelete, onSeats }: {
  event: EventItem; admin: boolean; onBook: () => void; onEdit: () => void; onDelete: () => void; onSeats: () => void
}) {
  const soldOut = event.seatsAvailable < 1
  const started = hasStarted(event.startsAt)
  return (
    <article className="feature-card">
      <div className="feature-photo"><img src={imageFor(event.category)} alt={`${event.name} at ${event.venue}`} /><span className="photo-tag"><Sparkles size={13} /> THE ONE TO CATCH</span><span className="feature-index">01</span></div>
      <div className="feature-info">
        <div className="feature-meta"><span className="category-chip">{event.category}</span><span>{event.seatsAvailable} seats left</span></div>
        <h3>{event.name}</h3>
        <p className="feature-subtitle">A little escape from the everyday.</p>
        <div className="feature-details"><span><CalendarDays size={16} /> {prettyDate(event.startsAt)}</span><span><Clock3 size={16} /> {prettyTime(event.startsAt)}</span><span><MapPin size={16} /> {event.venue}</span></div>
        <div className="feature-bottom"><div><span className="price-label">YOUR EVENING, FROM</span><strong>{money(event.ticketPrice)}</strong></div><div className="feature-actions">{admin && <AdminActions onEdit={onEdit} onDelete={onDelete} onSeats={onSeats} />}<button className="button button-lime" onClick={onBook} disabled={soldOut || started}>{soldOut ? 'Sold out' : started ? 'Started' : 'Find my seat'} {!soldOut && !started && <ArrowRight size={16} />}</button></div></div>
      </div>
    </article>
  )
}

function EventCard({ event, index, admin, onBook, onEdit, onDelete, onSeats }: {
  event: EventItem; index: number; admin: boolean; onBook: () => void; onEdit: () => void; onDelete: () => void; onSeats: () => void
}) {
  const soldOut = event.seatsAvailable < 1
  const started = hasStarted(event.startsAt)
  const date = new Date(event.startsAt)
  return (
    <article className="event-card" style={{ animationDelay: `${index * 70}ms` }}>
      <div className="event-image"><img src={imageFor(event.category)} alt={`${event.name} event`} loading="lazy" /><div className="event-date-badge"><span>{date.toLocaleDateString('en-IN', { month: 'short' }).toUpperCase()}</span><b>{date.getDate()}</b></div><span className="event-category">{event.category}</span></div>
      <div className="event-card-body">
        <div className="event-card-meta"><span><Clock3 size={13} /> {prettyTime(event.startsAt)}</span><span>{event.seatsAvailable} left</span></div>
        <h4>{event.name}</h4>
        <p className="event-venue"><MapPin size={14} /> {event.venue}</p>
        <div className="event-card-footer"><strong>{money(event.ticketPrice)}<small> / person</small></strong><div className="card-actions">{admin && <AdminActions onEdit={onEdit} onDelete={onDelete} onSeats={onSeats} compact />}<button className="card-book" onClick={onBook} disabled={soldOut || started} aria-label={`${soldOut ? 'Sold out' : started ? 'Event started' : 'Book'} ${event.name}`}>{soldOut ? 'Sold out' : started ? 'Started' : <ArrowUpRight size={17} />}</button></div></div>
      </div>
    </article>
  )
}

function AdminActions({ onEdit, onDelete, onSeats, compact = false }: { onEdit: () => void; onDelete: () => void; onSeats: () => void; compact?: boolean }) {
  return <div className={`admin-actions ${compact ? 'compact' : ''}`}>
    <button onClick={onEdit} title="Edit event" aria-label="Edit event"><span>Edit</span><Plus size={14} /></button>
    <button onClick={onSeats} title="Add seats" aria-label="Add seats"><span>Seats</span><Ticket size={14} /></button>
    <button className="delete-action" onClick={onDelete} title="Delete event" aria-label="Delete event"><span>Delete</span><X size={14} /></button>
  </div>
}

function Modal({ children, onClose, labelledBy, wide = false }: { children: React.ReactNode; onClose: () => void; labelledBy: string; wide?: boolean }) {
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => { if (event.key === 'Escape') onClose() }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [onClose])
  return (
    <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose() }}>
      <section className={`modal-card ${wide ? 'modal-wide' : ''}`} role="dialog" aria-modal="true" aria-labelledby={labelledBy}>
        <button className="modal-close" onClick={onClose} aria-label="Close dialog"><X size={18} /></button>
        {children}
      </section>
    </div>
  )
}

export default App

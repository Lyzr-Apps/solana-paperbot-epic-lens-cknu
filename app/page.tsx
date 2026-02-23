'use client'

import { useState, useEffect, useCallback, useMemo } from 'react'
import { callAIAgent } from '@/lib/aiAgent'
import { cn } from '@/lib/utils'
import {
  RiDashboardLine,
  RiExchangeLine,
  RiFileChartLine,
  RiSettings4Line,
  RiMenuFoldLine,
  RiMenuUnfoldLine,
  RiArrowUpSLine,
  RiArrowDownSLine,
  RiStopCircleLine,
  RiPlayCircleLine,
  RiSearchLine,
  RiAlertLine,
  RiCheckLine,
  RiCloseLine,
  RiArrowLeftSLine,
  RiArrowRightSLine,
  RiAddLine,
  RiDeleteBinLine,
  RiPauseLine,
  RiLoader4Line,
  RiCalendarScheduleLine,
  RiEyeLine,
} from 'react-icons/ri'
import {
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Area,
  ComposedChart,
  Line,
} from 'recharts'

// ─── CONSTANTS ───────────────────────────────────────────
const AGENT_IDS = {
  tradeAnalysis: '699b4c8367cd897226785e22',
  reportGenerator: '699b4c8309b5fe7ffc6ff0c0',
  alertComposer: '699b4c84458d38ce831d29f8',
} as const

const SCHEDULE_ID = '699b4c8a399dfadeac384cde'

const PAIRS = ['SOL/USDC', 'SOL/USDT', 'RAY/USDC', 'BONK/SOL', 'JTO/SOL', 'PYTH/USDC']
const DEXES = ['Raydium', 'Orca', 'Jupiter', 'Meteora']
const STATUSES = ['Executed', 'Skipped', 'Below Threshold'] as const
const SKIP_REASONS = ['Slippage too high', 'Below profit threshold', 'Cooldown active', 'Insufficient liquidity', 'Latency penalty exceeded']

type Screen = 'dashboard' | 'opportunities' | 'reports' | 'settings'

// ─── TYPES ───────────────────────────────────────────────
interface Trade {
  id: string
  pair: string
  direction: string
  leg1Dex: string
  leg2Dex: string
  leg1Route: string
  leg2Route: string
  inputAmount: number
  outputAmount: number
  profit: number
  profitPct: number
  networkFee: number
  slippage: number
  latencyPenalty: number
  totalCost: number
  timestamp: Date
  status: typeof STATUSES[number]
  skipReason: string
  quote1Price: number
  quote2Price: number
  spread: number
}

interface EquityPoint {
  time: string
  equity: number
  drawdown: number
}

interface Alert {
  id: string
  type: string
  severity: 'INFO' | 'WARNING' | 'CRITICAL'
  message: string
  timestamp: Date
}

interface Report {
  id: string
  type: 'End-of-Day' | '7-Day Rolling'
  date: string
  generatedAt: Date
  data: Record<string, string> | null
}

interface Settings {
  profitThreshold: number
  latencyPenalty: number
  slippageBuffer: number
  scanInterval: number
  maxTradeSize: number
  absoluteCap: number
  cooldown: number
  dailyStopLoss: number
  dailyTakeProfit: number
  pairs: { mint: string; label: string; enabled: boolean }[]
  startingBalance: number
  dailyTopUp: boolean
  dailyTopUpAmount: number
  telegramBotToken: string
  telegramChatId: string
  discordWebhookUrl: string
  alertTypes: Record<string, boolean>
  rateLimitInterval: number
}

// ─── DATA GENERATION ─────────────────────────────────────
function gid(): string {
  return Math.random().toString(36).substring(2, 11)
}

function rb(min: number, max: number): number {
  return Math.random() * (max - min) + min
}

function generateTrades(count: number): Trade[] {
  const now = Date.now()
  const trades: Trade[] = []
  for (let i = 0; i < count; i++) {
    const pair = PAIRS[Math.floor(Math.random() * PAIRS.length)]
    const isWin = Math.random() < 0.65
    const profitPct = isWin ? rb(0.05, 0.35) : rb(-0.15, -0.02)
    const inputAmount = rb(50, 500)
    const profit = inputAmount * (profitPct / 100)
    const networkFee = rb(0.0001, 0.005)
    const slippageVal = rb(0.001, 0.01) * inputAmount
    const latPenalty = rb(0.0005, 0.003) * inputAmount
    const totalCost = networkFee + slippageVal + latPenalty
    const status = Math.random() < 0.6 ? 'Executed' as const : Math.random() < 0.5 ? 'Skipped' as const : 'Below Threshold' as const
    const [t1, t2] = pair.split('/')
    const leg1Dex = DEXES[Math.floor(Math.random() * DEXES.length)]
    let leg2Dex = DEXES[Math.floor(Math.random() * DEXES.length)]
    while (leg2Dex === leg1Dex) leg2Dex = DEXES[Math.floor(Math.random() * DEXES.length)]
    const q1 = rb(0.95, 1.05)
    const q2 = q1 * (1 + profitPct / 100)
    trades.push({
      id: gid(),
      pair,
      direction: `${t1} -> ${t2} -> ${t1}`,
      leg1Dex,
      leg2Dex,
      leg1Route: `${t1} -> ${t2} via ${leg1Dex}`,
      leg2Route: `${t2} -> ${t1} via ${leg2Dex}`,
      inputAmount,
      outputAmount: inputAmount + profit - totalCost,
      profit: profit - totalCost,
      profitPct,
      networkFee,
      slippage: slippageVal,
      latencyPenalty: latPenalty,
      totalCost,
      timestamp: new Date(now - Math.random() * 7 * 24 * 60 * 60 * 1000),
      status,
      skipReason: status !== 'Executed' ? SKIP_REASONS[Math.floor(Math.random() * SKIP_REASONS.length)] : '',
      quote1Price: q1,
      quote2Price: q2,
      spread: Math.abs(q2 - q1) / q1 * 100,
    })
  }
  return trades.sort((a, b) => b.timestamp.getTime() - a.timestamp.getTime())
}

function generateEquityCurve(): EquityPoint[] {
  const pts: EquityPoint[] = []
  let equity = 10000
  let peak = equity
  const now = Date.now()
  const start = now - 7 * 24 * 60 * 60 * 1000
  for (let t = start; t <= now; t += 3600000) {
    equity += rb(-15, 25)
    if (equity > peak) peak = equity
    const dd = ((peak - equity) / peak) * 100
    pts.push({
      time: new Date(t).toLocaleDateString('en-US', { month: 'short', day: 'numeric', hour: '2-digit' }),
      equity: Math.round(equity * 100) / 100,
      drawdown: Math.round(dd * 100) / 100,
    })
  }
  return pts
}

function generateAlerts(): Alert[] {
  const types = [
    { type: 'Trade Executed', severity: 'INFO' as const, msg: 'SOL/USDC arb executed +0.12% via Raydium/Orca' },
    { type: 'Stop-Loss Hit', severity: 'CRITICAL' as const, msg: 'Daily stop-loss triggered at -3.0%. Bot paused.' },
    { type: 'API Degradation', severity: 'WARNING' as const, msg: 'Jupiter API latency >500ms detected' },
    { type: 'Liquidity Warning', severity: 'WARNING' as const, msg: 'BONK/SOL liquidity below threshold on Meteora' },
    { type: 'Trade Executed', severity: 'INFO' as const, msg: 'RAY/USDC arb executed +0.08% via Jupiter/Raydium' },
  ]
  return types.map((t, i) => ({ id: gid(), ...t, message: t.msg, timestamp: new Date(Date.now() - i * 300000) }))
}

// ─── SPARKLINE ───────────────────────────────────────────
function Sparkline({ data, color, height = 28 }: { data: number[]; color: string; height?: number }) {
  if (!Array.isArray(data) || data.length < 2) return null
  const max = Math.max(...data)
  const min = Math.min(...data)
  const range = max - min || 1
  const w = 72
  const points = data.map((v, i) => `${(i / (data.length - 1)) * w},${height - ((v - min) / range) * (height - 4) - 2}`).join(' ')
  return (
    <svg width={w} height={height} className="inline-block">
      <polyline fill="none" stroke={color} strokeWidth="1.5" points={points} />
    </svg>
  )
}

// ─── METRIC CARD ─────────────────────────────────────────
function MetricCard({ label, value, delta, up, sparkData, sparkColor }: {
  label: string; value: string; delta?: string; up?: boolean; sparkData: number[]; sparkColor: string
}) {
  return (
    <div className="border border-border bg-card rounded-sm p-3 flex flex-col gap-1">
      <span className="text-[11px] text-muted-foreground uppercase tracking-wider font-medium">{label}</span>
      <div className="flex items-end justify-between gap-2">
        <span className="text-lg font-mono font-semibold text-card-foreground leading-none">{value}</span>
        <Sparkline data={sparkData} color={sparkColor} />
      </div>
      {delta && (
        <div className={cn('flex items-center gap-0.5 text-[11px] font-mono', up ? 'text-[hsl(160,70%,45%)]' : 'text-[hsl(0,75%,55%)]')}>
          {up ? <RiArrowUpSLine size={14} /> : <RiArrowDownSLine size={14} />}
          {delta}
        </div>
      )}
    </div>
  )
}

// ─── SLIDER INPUT ────────────────────────────────────────
function SliderInput({ label, value, onChange, min, max, step = 1, unit = '' }: {
  label: string; value: number; onChange: (v: number) => void; min: number; max: number; step?: number; unit?: string
}) {
  return (
    <div className="space-y-1">
      <div className="flex justify-between text-[11px]">
        <span className="text-muted-foreground">{label}</span>
        <span className="font-mono">{value}{unit}</span>
      </div>
      <div className="flex items-center gap-2">
        <input type="range" min={min} max={max} step={step} value={value} onChange={e => onChange(Number(e.target.value))} className="flex-1 h-1 bg-muted rounded-sm appearance-none cursor-pointer [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:w-3 [&::-webkit-slider-thumb]:h-3 [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:bg-primary" />
        <input type="number" min={min} max={max} step={step} value={value} onChange={e => onChange(Number(e.target.value))} className="w-16 bg-input border border-border rounded-sm px-1.5 py-0.5 text-xs font-mono text-foreground" />
      </div>
    </div>
  )
}

// ─── STATUS BADGES ───────────────────────────────────────
function StatusBadge({ status }: { status: string }) {
  const c: Record<string, string> = {
    Executed: 'bg-[hsl(160,70%,45%)]/15 text-[hsl(160,70%,45%)]',
    Skipped: 'bg-[hsl(35,85%,55%)]/15 text-[hsl(35,85%,55%)]',
    'Below Threshold': 'bg-[hsl(0,75%,55%)]/15 text-[hsl(0,75%,55%)]',
  }
  return <span className={cn('px-1.5 py-0.5 rounded-sm text-[10px] font-medium uppercase whitespace-nowrap', c[status] || 'bg-muted text-muted-foreground')}>{status}</span>
}

function SeverityBadge({ severity }: { severity: string }) {
  const c: Record<string, string> = {
    INFO: 'bg-[hsl(220,80%,55%)]/15 text-[hsl(220,80%,55%)]',
    WARNING: 'bg-[hsl(35,85%,55%)]/15 text-[hsl(35,85%,55%)]',
    CRITICAL: 'bg-[hsl(0,75%,55%)]/15 text-[hsl(0,75%,55%)]',
  }
  return <span className={cn('px-1.5 py-0.5 rounded-sm text-[10px] font-medium uppercase', c[severity] || '')}>{severity}</span>
}

function PnLText({ value, className: cls }: { value: number; className?: string }) {
  return (
    <span className={cn('font-mono', value >= 0 ? 'text-[hsl(160,70%,45%)]' : 'text-[hsl(0,75%,55%)]', cls)}>
      {value >= 0 ? '+' : ''}{value.toFixed(4)}
    </span>
  )
}

// ─── CHART TOOLTIP ───────────────────────────────────────
function ChartTooltip({ active, payload, label }: any) {
  if (!active || !Array.isArray(payload) || payload.length === 0) return null
  return (
    <div className="bg-popover border border-border rounded-sm p-2 text-xs shadow-lg">
      <p className="text-muted-foreground mb-1">{label}</p>
      {payload.map((p: any, i: number) => (
        <p key={i} className="font-mono" style={{ color: p.color }}>
          {p.name}: {typeof p.value === 'number' ? p.value.toFixed(2) : p.value}
        </p>
      ))}
    </div>
  )
}

// ─── MAIN COMPONENT ──────────────────────────────────────
export default function SolArbDashboard() {
  const [screen, setScreen] = useState<Screen>('dashboard')
  const [sidebarOpen, setSidebarOpen] = useState(true)
  const [botActive, setBotActive] = useState(true)

  // Data
  const [trades] = useState<Trade[]>(() => generateTrades(60))
  const [equityCurve] = useState<EquityPoint[]>(() => generateEquityCurve())
  const [alerts, setAlerts] = useState<Alert[]>(() => generateAlerts())
  const [opportunities, setOpportunities] = useState<Trade[]>(() => generateTrades(80))

  // Trade detail
  const [selectedTrade, setSelectedTrade] = useState<Trade | null>(null)
  const [tradeExplanation, setTradeExplanation] = useState<Record<string, string> | null>(null)
  const [explainLoading, setExplainLoading] = useState(false)

  // Reports
  const [reportType, setReportType] = useState<'End-of-Day' | '7-Day Rolling'>('End-of-Day')
  const [reportDate, setReportDate] = useState(() => new Date().toISOString().split('T')[0])
  const [reportLoading, setReportLoading] = useState(false)
  const [currentReport, setCurrentReport] = useState<Record<string, string> | null>(null)
  const [reportHistory, setReportHistory] = useState<Report[]>([
    { id: gid(), type: 'End-of-Day', date: new Date(Date.now() - 86400000).toISOString().split('T')[0], generatedAt: new Date(Date.now() - 86400000), data: null },
    { id: gid(), type: 'End-of-Day', date: new Date(Date.now() - 172800000).toISOString().split('T')[0], generatedAt: new Date(Date.now() - 172800000), data: null },
  ])

  // Schedule
  const [scheduleActive, setScheduleActive] = useState(true)
  const [scheduleLoading, setScheduleLoading] = useState(false)

  // Settings
  const [settings, setSettings] = useState<Settings>({
    profitThreshold: 10, latencyPenalty: 3, slippageBuffer: 8, scanInterval: 5,
    maxTradeSize: 5, absoluteCap: 500, cooldown: 30, dailyStopLoss: 3, dailyTakeProfit: 15,
    pairs: [
      { mint: 'So11111111111111111111111111111111111112', label: 'SOL/USDC', enabled: true },
      { mint: 'Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB', label: 'SOL/USDT', enabled: true },
      { mint: '4k3Dyjzvzp8eMZWUXbBCjEvwSkkk59S5iCNLY3QrkX6R', label: 'RAY/USDC', enabled: true },
      { mint: 'DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263', label: 'BONK/SOL', enabled: false },
    ],
    startingBalance: 10000, dailyTopUp: false, dailyTopUpAmount: 100,
    telegramBotToken: '', telegramChatId: '', discordWebhookUrl: '',
    alertTypes: { 'Trade Executed': true, 'Stop-Loss Hit': true, 'Take-Profit Hit': true, 'API Degradation': true, 'Liquidity Warning': false },
    rateLimitInterval: 60,
  })
  const [settingsSaved, setSettingsSaved] = useState(false)
  const [newPairMint, setNewPairMint] = useState('')

  // Opp filters
  const [oppPairFilter, setOppPairFilter] = useState('all')
  const [oppStatusFilter, setOppStatusFilter] = useState('all')
  const [oppPage, setOppPage] = useState(0)
  const OPP_PER_PAGE = 15

  // Sort
  const [tradeSort, setTradeSort] = useState<{ col: string; asc: boolean }>({ col: 'timestamp', asc: false })

  // Live feed simulation
  useEffect(() => {
    if (!botActive) return
    const interval = setInterval(() => {
      const newOpp = generateTrades(1)[0]
      newOpp.timestamp = new Date()
      setOpportunities(prev => [newOpp, ...prev].slice(0, 100))
      if (Math.random() < 0.25) {
        const alertTypes = [
          { type: 'Trade Executed', severity: 'INFO' as const, msg: `${newOpp.pair} arb ${newOpp.profit > 0 ? '+' : ''}${newOpp.profitPct.toFixed(2)}%` },
          { type: 'Liquidity Warning', severity: 'WARNING' as const, msg: `Low liquidity on ${newOpp.leg1Dex} for ${newOpp.pair}` },
        ]
        const pick = alertTypes[Math.floor(Math.random() * alertTypes.length)]
        setAlerts(prev => [{ id: gid(), ...pick, message: pick.msg, timestamp: new Date() }, ...prev].slice(0, 20))
      }
    }, 4000)
    return () => clearInterval(interval)
  }, [botActive])

  // Computed
  const executedTrades = useMemo(() => trades.filter(t => t.status === 'Executed'), [trades])
  const totalPnL = useMemo(() => executedTrades.reduce((s, t) => s + t.profit, 0), [executedTrades])
  const todayTrades = useMemo(() => {
    const today = new Date()
    today.setHours(0, 0, 0, 0)
    return executedTrades.filter(t => t.timestamp >= today)
  }, [executedTrades])
  const todayPnL = useMemo(() => todayTrades.reduce((s, t) => s + t.profit, 0), [todayTrades])
  const winRate = useMemo(() => {
    if (executedTrades.length === 0) return 0
    return (executedTrades.filter(t => t.profit > 0).length / executedTrades.length) * 100
  }, [executedTrades])
  const avgWinLoss = useMemo(() => {
    const wins = executedTrades.filter(t => t.profit > 0)
    const losses = executedTrades.filter(t => t.profit <= 0)
    const avgW = wins.length > 0 ? wins.reduce((s, t) => s + t.profit, 0) / wins.length : 0
    const avgL = losses.length > 0 ? Math.abs(losses.reduce((s, t) => s + t.profit, 0) / losses.length) : 1
    return avgL > 0 ? avgW / avgL : 0
  }, [executedTrades])
  const maxDrawdown = useMemo(() => {
    if (!Array.isArray(equityCurve) || equityCurve.length === 0) return 0
    return Math.max(...equityCurve.map(p => p.drawdown))
  }, [equityCurve])
  const paperBalance = useMemo(() => settings.startingBalance + totalPnL, [settings.startingBalance, totalPnL])

  const balanceSparkData = useMemo(() => equityCurve.slice(-20).map(p => p.equity), [equityCurve])
  const pnlSparkData = useMemo(() => {
    let cum = 0
    return executedTrades.slice(0, 20).map(t => { cum += t.profit; return cum })
  }, [executedTrades])

  const sortedRecentTrades = useMemo(() => {
    const t = [...executedTrades].slice(0, 20)
    return t.sort((a: any, b: any) => {
      const va = a[tradeSort.col]
      const vb = b[tradeSort.col]
      if (va instanceof Date && vb instanceof Date) return tradeSort.asc ? va.getTime() - vb.getTime() : vb.getTime() - va.getTime()
      if (typeof va === 'number') return tradeSort.asc ? va - vb : vb - va
      return tradeSort.asc ? String(va).localeCompare(String(vb)) : String(vb).localeCompare(String(va))
    })
  }, [executedTrades, tradeSort])

  const filteredOpps = useMemo(() => {
    let r = opportunities
    if (oppPairFilter !== 'all') r = r.filter(o => o.pair === oppPairFilter)
    if (oppStatusFilter !== 'all') r = r.filter(o => o.status === oppStatusFilter)
    return r
  }, [opportunities, oppPairFilter, oppStatusFilter])
  const pagedOpps = useMemo(() => filteredOpps.slice(oppPage * OPP_PER_PAGE, (oppPage + 1) * OPP_PER_PAGE), [filteredOpps, oppPage])
  const totalOppPages = Math.max(1, Math.ceil(filteredOpps.length / OPP_PER_PAGE))

  // ─── HANDLERS ──────────────────────────────────────────
  const handleExplainTrade = useCallback(async (trade: Trade) => {
    setExplainLoading(true)
    setTradeExplanation(null)
    try {
      const msg = `Analyze this paper trade:
Pair: ${trade.pair}
Direction: ${trade.direction}
Input: ${trade.inputAmount.toFixed(4)}
Output: ${trade.outputAmount.toFixed(4)}
Profit: ${trade.profit.toFixed(4)} (${trade.profitPct.toFixed(3)}%)
Leg 1: ${trade.leg1Route} at price ${trade.quote1Price.toFixed(6)}
Leg 2: ${trade.leg2Route} at price ${trade.quote2Price.toFixed(6)}
Spread: ${trade.spread.toFixed(4)}%
Network Fee: ${trade.networkFee.toFixed(6)}
Slippage Applied: ${trade.slippage.toFixed(6)}
Latency Penalty: ${trade.latencyPenalty.toFixed(6)}
Total Cost: ${trade.totalCost.toFixed(6)}
Status: ${trade.status}
${trade.skipReason ? `Skip Reason: ${trade.skipReason}` : ''}`

      const result = await callAIAgent(msg, AGENT_IDS.tradeAnalysis)
      if (result.success && result.response?.result) {
        const d = result.response.result
        setTradeExplanation({
          trade_summary: typeof d.trade_summary === 'string' ? d.trade_summary : '',
          arbitrage_path: typeof d.arbitrage_path === 'string' ? d.arbitrage_path : '',
          quote_comparison: typeof d.quote_comparison === 'string' ? d.quote_comparison : '',
          filter_analysis: typeof d.filter_analysis === 'string' ? d.filter_analysis : '',
          fill_breakdown: typeof d.fill_breakdown === 'string' ? d.fill_breakdown : '',
          cost_analysis: typeof d.cost_analysis === 'string' ? d.cost_analysis : '',
          assessment: typeof d.assessment === 'string' ? d.assessment : '',
          confidence_level: typeof d.confidence_level === 'string' ? d.confidence_level : '',
        })
      }
    } catch (e) {
      console.error('Trade analysis error:', e)
    }
    setExplainLoading(false)
  }, [])

  const handleGenerateReport = useCallback(async () => {
    setReportLoading(true)
    setCurrentReport(null)
    try {
      const msg = `Generate a ${reportType} report for ${reportDate}.
Summary metrics:
- Total executed trades: ${executedTrades.length}
- Win rate: ${winRate.toFixed(1)}%
- Total PnL: $${totalPnL.toFixed(2)}
- Max drawdown: ${maxDrawdown.toFixed(2)}%
- Average win/loss ratio: ${avgWinLoss.toFixed(2)}
- Paper balance: $${paperBalance.toFixed(2)}
- Active pairs: ${settings.pairs.filter(p => p.enabled).map(p => p.label).join(', ')}
- Profit threshold: ${settings.profitThreshold} bps
- Slippage buffer: ${settings.slippageBuffer} bps`

      const result = await callAIAgent(msg, AGENT_IDS.reportGenerator)
      if (result.success && result.response?.result) {
        const d = result.response.result
        const report: Record<string, string> = {
          executive_summary: typeof d.executive_summary === 'string' ? d.executive_summary : '',
          key_metrics: typeof d.key_metrics === 'string' ? d.key_metrics : '',
          performance_analysis: typeof d.performance_analysis === 'string' ? d.performance_analysis : '',
          risk_events: typeof d.risk_events === 'string' ? d.risk_events : '',
          pair_analysis: typeof d.pair_analysis === 'string' ? d.pair_analysis : '',
          recommendations: typeof d.recommendations === 'string' ? d.recommendations : '',
          report_period: typeof d.report_period === 'string' ? d.report_period : reportDate,
          report_type: typeof d.report_type === 'string' ? d.report_type : reportType,
        }
        setCurrentReport(report)
        setReportHistory(prev => [{
          id: gid(), type: reportType, date: reportDate, generatedAt: new Date(), data: report,
        }, ...prev])
      }
    } catch (e) {
      console.error('Report generation error:', e)
    }
    setReportLoading(false)
  }, [reportType, reportDate, executedTrades.length, winRate, totalPnL, maxDrawdown, avgWinLoss, paperBalance, settings])

  const handleToggleSchedule = useCallback(async () => {
    setScheduleLoading(true)
    try {
      const action = scheduleActive ? 'pause' : 'resume'
      const res = await fetch('/api/scheduler', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, schedule_id: SCHEDULE_ID }),
      })
      if (res.ok) setScheduleActive(!scheduleActive)
    } catch (e) {
      console.error('Schedule toggle error:', e)
    }
    setScheduleLoading(false)
  }, [scheduleActive])

  const handleSort = (col: string) => {
    setTradeSort(prev => ({ col, asc: prev.col === col ? !prev.asc : false }))
  }

  const SortIcon = ({ col }: { col: string }) => {
    if (tradeSort.col !== col) return null
    return tradeSort.asc ? <RiArrowUpSLine size={12} className="inline ml-0.5" /> : <RiArrowDownSLine size={12} className="inline ml-0.5" />
  }

  const chartData = useMemo(() => {
    if (!Array.isArray(equityCurve)) return []
    return equityCurve.filter((_, i) => i % 4 === 0)
  }, [equityCurve])

  const navItems: { id: Screen; label: string; icon: React.ReactNode }[] = [
    { id: 'dashboard', label: 'Dashboard', icon: <RiDashboardLine size={18} /> },
    { id: 'opportunities', label: 'Opportunities', icon: <RiSearchLine size={18} /> },
    { id: 'reports', label: 'Reports', icon: <RiFileChartLine size={18} /> },
    { id: 'settings', label: 'Settings', icon: <RiSettings4Line size={18} /> },
  ]

  // ─── DASHBOARD ─────────────────────────────────────────
  const renderDashboard = () => (
    <div className="space-y-3">
      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-2">
        <MetricCard label="Paper Balance" value={`$${paperBalance.toFixed(2)}`} delta={`${totalPnL >= 0 ? '+' : ''}$${totalPnL.toFixed(2)}`} up={totalPnL >= 0} sparkData={balanceSparkData} sparkColor="hsl(220,80%,60%)" />
        <MetricCard label="Today's PnL" value={`$${todayPnL.toFixed(2)}`} delta={`${((todayPnL / (paperBalance || 1)) * 100).toFixed(2)}%`} up={todayPnL >= 0} sparkData={pnlSparkData} sparkColor={todayPnL >= 0 ? 'hsl(160,70%,50%)' : 'hsl(0,75%,55%)'} />
        <MetricCard label="7-Day PnL" value={`$${totalPnL.toFixed(2)}`} delta={`${((totalPnL / (settings.startingBalance || 1)) * 100).toFixed(2)}%`} up={totalPnL >= 0} sparkData={[...pnlSparkData].reverse()} sparkColor={totalPnL >= 0 ? 'hsl(160,70%,50%)' : 'hsl(0,75%,55%)'} />
        <MetricCard label="Win Rate" value={`${winRate.toFixed(1)}%`} up={winRate >= 50} sparkData={Array.from({ length: 10 }, () => rb(55, 75))} sparkColor="hsl(280,60%,60%)" />
        <MetricCard label="Win/Loss Ratio" value={`${avgWinLoss.toFixed(2)}:1`} up={avgWinLoss >= 1} sparkData={Array.from({ length: 10 }, () => rb(1.5, 3))} sparkColor="hsl(35,85%,55%)" />
        <MetricCard label="Max Drawdown" value={`-${maxDrawdown.toFixed(2)}%`} delta={`${maxDrawdown.toFixed(2)}%`} up={false} sparkData={equityCurve.slice(-20).map(p => p.drawdown)} sparkColor="hsl(0,75%,55%)" />
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-5 gap-3">
        <div className="xl:col-span-3 border border-border bg-card rounded-sm p-3">
          <h3 className="text-[11px] font-medium text-muted-foreground uppercase tracking-wider mb-2">Equity Curve & Drawdown</h3>
          <div className="h-[260px]">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={chartData} margin={{ top: 5, right: 5, bottom: 5, left: 5 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="hsl(220,18%,18%)" />
                <XAxis dataKey="time" tick={{ fontSize: 9, fill: 'hsl(220,12%,55%)' }} interval="preserveStartEnd" />
                <YAxis yAxisId="equity" tick={{ fontSize: 9, fill: 'hsl(220,12%,55%)' }} domain={['auto', 'auto']} />
                <YAxis yAxisId="dd" orientation="right" tick={{ fontSize: 9, fill: 'hsl(220,12%,55%)' }} domain={[0, 'auto']} />
                <Tooltip content={<ChartTooltip />} />
                <Area yAxisId="dd" type="monotone" dataKey="drawdown" fill="hsl(0,75%,55%)" fillOpacity={0.08} stroke="none" name="Drawdown %" />
                <Line yAxisId="equity" type="monotone" dataKey="equity" stroke="hsl(220,80%,60%)" strokeWidth={1.5} dot={false} name="Equity $" />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="xl:col-span-2 flex flex-col gap-3">
          <div className="border border-border bg-card rounded-sm p-3 flex-1 overflow-hidden">
            <h3 className="text-[11px] font-medium text-muted-foreground uppercase tracking-wider mb-2">Recent Executed Trades</h3>
            <div className="overflow-auto max-h-[140px]">
              <table className="w-full text-[11px]">
                <thead>
                  <tr className="border-b border-border text-muted-foreground">
                    <th className="text-left py-1 cursor-pointer select-none" onClick={() => handleSort('pair')}>Pair<SortIcon col="pair" /></th>
                    <th className="text-right py-1 cursor-pointer select-none" onClick={() => handleSort('profit')}>PnL<SortIcon col="profit" /></th>
                    <th className="text-right py-1 cursor-pointer select-none" onClick={() => handleSort('timestamp')}>Time<SortIcon col="timestamp" /></th>
                  </tr>
                </thead>
                <tbody>
                  {sortedRecentTrades.map(t => (
                    <tr key={t.id} className="border-b border-border/50 hover:bg-secondary/30 cursor-pointer transition-colors" onClick={() => { setSelectedTrade(t); setTradeExplanation(null) }}>
                      <td className="py-1 font-mono">{t.pair}</td>
                      <td className="text-right py-1"><PnLText value={t.profit} /></td>
                      <td className="text-right py-1 text-muted-foreground">{t.timestamp.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="border border-border bg-card rounded-sm p-3 flex-1 overflow-hidden">
            <div className="flex items-center justify-between mb-2">
              <h3 className="text-[11px] font-medium text-muted-foreground uppercase tracking-wider">Live Opportunity Feed</h3>
              {botActive && <span className="w-2 h-2 rounded-full bg-[hsl(160,70%,45%)] animate-pulse" />}
            </div>
            <div className="overflow-auto max-h-[140px] space-y-0.5">
              {opportunities.slice(0, 15).map(o => (
                <div key={o.id} className="flex items-center justify-between text-[11px] py-0.5 border-b border-border/30">
                  <span className="font-mono">{o.pair}</span>
                  <div className="flex items-center gap-2">
                    <PnLText value={o.profitPct} className="text-[10px]" />
                    <StatusBadge status={o.status} />
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      <div className="border border-border bg-card rounded-sm p-2">
        <div className="flex items-center gap-2 mb-1">
          <RiAlertLine size={14} className="text-muted-foreground" />
          <span className="text-[10px] text-muted-foreground uppercase tracking-wider">Recent Alerts</span>
        </div>
        <div className="space-y-0.5 max-h-[80px] overflow-auto">
          {alerts.slice(0, 5).map(a => (
            <div key={a.id} className="flex items-center gap-2 text-[11px]">
              <SeverityBadge severity={a.severity} />
              <span className="text-card-foreground flex-1 truncate">{a.message}</span>
              <span className="text-muted-foreground font-mono text-[10px] shrink-0">{a.timestamp.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  )

  // ─── TRADE DETAIL MODAL ────────────────────────────────
  const renderTradeDetail = () => {
    if (!selectedTrade) return null
    const t = selectedTrade
    return (
      <div className="fixed inset-0 z-50 flex justify-end">
        <div className="absolute inset-0 bg-black/60" onClick={() => setSelectedTrade(null)} />
        <div className="relative w-full max-w-lg bg-card border-l border-border overflow-y-auto">
          <div className="sticky top-0 bg-card border-b border-border p-3 flex items-center justify-between z-10">
            <h2 className="text-sm font-semibold">Trade Detail</h2>
            <button onClick={() => setSelectedTrade(null)} className="text-muted-foreground hover:text-foreground transition-colors"><RiCloseLine size={18} /></button>
          </div>
          <div className="p-4 space-y-4">
            <div className="border border-border rounded-sm p-3 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-sm font-mono font-semibold">{t.pair}</span>
                <StatusBadge status={t.status} />
              </div>
              <div className="text-[11px] text-muted-foreground">{t.direction}</div>
              <div className="grid grid-cols-2 gap-2 text-[11px]">
                <div><span className="text-muted-foreground">Input: </span><span className="font-mono">{t.inputAmount.toFixed(4)}</span></div>
                <div><span className="text-muted-foreground">Output: </span><span className="font-mono">{t.outputAmount.toFixed(4)}</span></div>
                <div><span className="text-muted-foreground">Profit: </span><PnLText value={t.profit} /></div>
                <div><span className="text-muted-foreground">Spread: </span><span className="font-mono">{t.spread.toFixed(4)}%</span></div>
              </div>
              <div className="text-[10px] text-muted-foreground">{t.timestamp.toLocaleString()}</div>
            </div>

            <div className="border border-border rounded-sm p-3">
              <h4 className="text-[11px] text-muted-foreground uppercase tracking-wider mb-2">Quote Comparison</h4>
              <table className="w-full text-[11px]">
                <thead>
                  <tr className="border-b border-border text-muted-foreground">
                    <th className="text-left py-1">Leg</th>
                    <th className="text-left py-1">Route</th>
                    <th className="text-right py-1">Price</th>
                  </tr>
                </thead>
                <tbody>
                  <tr className="border-b border-border/50">
                    <td className="py-1">Leg 1</td>
                    <td className="py-1 font-mono text-[10px]">{t.leg1Route}</td>
                    <td className="text-right py-1 font-mono">{t.quote1Price.toFixed(6)}</td>
                  </tr>
                  <tr>
                    <td className="py-1">Leg 2</td>
                    <td className="py-1 font-mono text-[10px]">{t.leg2Route}</td>
                    <td className="text-right py-1 font-mono">{t.quote2Price.toFixed(6)}</td>
                  </tr>
                </tbody>
              </table>
            </div>

            <div className="border border-border rounded-sm p-3">
              <h4 className="text-[11px] text-muted-foreground uppercase tracking-wider mb-2">Cost Breakdown</h4>
              <div className="space-y-1.5 text-[11px]">
                <div className="flex justify-between"><span className="text-muted-foreground">Network Fee</span><span className="font-mono">{t.networkFee.toFixed(6)}</span></div>
                <div className="flex justify-between"><span className="text-muted-foreground">Slippage Applied</span><span className="font-mono">{t.slippage.toFixed(6)}</span></div>
                <div className="flex justify-between"><span className="text-muted-foreground">Latency Penalty</span><span className="font-mono">{t.latencyPenalty.toFixed(6)}</span></div>
                <div className="flex justify-between border-t border-border pt-1.5 font-medium"><span>Total Cost</span><span className="font-mono">{t.totalCost.toFixed(6)}</span></div>
              </div>
            </div>

            <div className={cn('border rounded-sm p-3 text-center', t.profit >= 0 ? 'border-[hsl(160,70%,45%)]/30 bg-[hsl(160,70%,45%)]/5' : 'border-[hsl(0,75%,55%)]/30 bg-[hsl(0,75%,55%)]/5')}>
              <div className="text-[11px] text-muted-foreground uppercase">Net P&L</div>
              <div className={cn('text-xl font-mono font-semibold', t.profit >= 0 ? 'text-[hsl(160,70%,45%)]' : 'text-[hsl(0,75%,55%)]')}>
                {t.profit >= 0 ? '+' : ''}{t.profit.toFixed(4)}
              </div>
              <div className={cn('text-xs font-mono', t.profit >= 0 ? 'text-[hsl(160,70%,45%)]' : 'text-[hsl(0,75%,55%)]')}>
                ({t.profitPct.toFixed(3)}%)
              </div>
            </div>

            <button
              onClick={() => handleExplainTrade(t)}
              disabled={explainLoading}
              className="w-full py-2 bg-primary text-primary-foreground rounded-sm text-sm font-medium hover:opacity-90 transition-opacity disabled:opacity-50 flex items-center justify-center gap-2"
            >
              {explainLoading ? <><RiLoader4Line size={16} className="animate-spin" /> Analyzing...</> : <><RiEyeLine size={16} /> Explain Trade</>}
            </button>

            {tradeExplanation && (
              <div className="border border-primary/30 rounded-sm p-3 space-y-3 bg-primary/5">
                <h4 className="text-xs font-medium text-primary uppercase tracking-wider">AI Trade Analysis</h4>
                {Object.entries(tradeExplanation).map(([key, value]) => (
                  value ? (
                    <div key={key}>
                      <div className="text-[10px] text-muted-foreground uppercase tracking-wider mb-0.5">{key.replace(/_/g, ' ')}</div>
                      <p className="text-[11px] text-card-foreground leading-relaxed">{value}</p>
                    </div>
                  ) : null
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    )
  }

  // ─── OPPORTUNITIES ─────────────────────────────────────
  const renderOpportunities = () => (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-semibold">Opportunities Log</h2>
        <span className="text-[10px] text-muted-foreground">{filteredOpps.length} total</span>
      </div>

      <div className="flex flex-wrap gap-2">
        <select value={oppPairFilter} onChange={e => { setOppPairFilter(e.target.value); setOppPage(0) }} className="bg-input border border-border rounded-sm px-2 py-1 text-xs text-foreground">
          <option value="all">All Pairs</option>
          {PAIRS.map(p => <option key={p} value={p}>{p}</option>)}
        </select>
        <select value={oppStatusFilter} onChange={e => { setOppStatusFilter(e.target.value); setOppPage(0) }} className="bg-input border border-border rounded-sm px-2 py-1 text-xs text-foreground">
          <option value="all">All Statuses</option>
          {STATUSES.map(s => <option key={s} value={s}>{s}</option>)}
        </select>
      </div>

      <div className="border border-border bg-card rounded-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-[11px]">
            <thead>
              <tr className="border-b border-border bg-secondary/30">
                <th className="text-left p-2 text-muted-foreground font-medium">Timestamp</th>
                <th className="text-left p-2 text-muted-foreground font-medium">Pair</th>
                <th className="text-right p-2 text-muted-foreground font-medium">Expected Profit</th>
                <th className="text-right p-2 text-muted-foreground font-medium">Conservative Profit</th>
                <th className="text-center p-2 text-muted-foreground font-medium">Status</th>
                <th className="text-left p-2 text-muted-foreground font-medium">Skip Reason</th>
              </tr>
            </thead>
            <tbody>
              {pagedOpps.map(o => (
                <tr key={o.id} className="border-b border-border/50 hover:bg-secondary/20 cursor-pointer transition-colors" onClick={() => { setSelectedTrade(o); setTradeExplanation(null) }}>
                  <td className="p-2 font-mono text-muted-foreground">{o.timestamp.toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' } as any)}</td>
                  <td className="p-2 font-mono">{o.pair}</td>
                  <td className="p-2 text-right"><PnLText value={o.profitPct} /></td>
                  <td className="p-2 text-right"><PnLText value={o.profitPct * 0.7} /></td>
                  <td className="p-2 text-center"><StatusBadge status={o.status} /></td>
                  <td className="p-2 text-muted-foreground">{o.skipReason || '-'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="flex items-center justify-between p-2 border-t border-border bg-secondary/10">
          <span className="text-[10px] text-muted-foreground">Page {oppPage + 1} of {totalOppPages}</span>
          <div className="flex gap-1">
            <button disabled={oppPage === 0} onClick={() => setOppPage(p => p - 1)} className="p-1 rounded-sm hover:bg-secondary disabled:opacity-30 transition-colors"><RiArrowLeftSLine size={14} /></button>
            <button disabled={oppPage >= totalOppPages - 1} onClick={() => setOppPage(p => p + 1)} className="p-1 rounded-sm hover:bg-secondary disabled:opacity-30 transition-colors"><RiArrowRightSLine size={14} /></button>
          </div>
        </div>
      </div>
    </div>
  )

  // ─── REPORTS ───────────────────────────────────────────
  const renderReports = () => (
    <div className="space-y-3">
      <h2 className="text-sm font-semibold">Performance Reports</h2>

      <div className="flex flex-wrap items-center gap-2">
        <select value={reportType} onChange={e => setReportType(e.target.value as any)} className="bg-input border border-border rounded-sm px-2 py-1.5 text-xs text-foreground">
          <option>End-of-Day</option>
          <option>7-Day Rolling</option>
        </select>
        <input type="date" value={reportDate} onChange={e => setReportDate(e.target.value)} className="bg-input border border-border rounded-sm px-2 py-1 text-xs text-foreground" />
        <button onClick={handleGenerateReport} disabled={reportLoading} className="px-3 py-1.5 bg-primary text-primary-foreground rounded-sm text-xs font-medium hover:opacity-90 disabled:opacity-50 flex items-center gap-1.5 transition-opacity">
          {reportLoading ? <><RiLoader4Line size={14} className="animate-spin" /> Generating...</> : <><RiFileChartLine size={14} /> Generate Report</>}
        </button>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-3">
        <div className="xl:col-span-2 border border-border bg-card rounded-sm p-4 min-h-[400px]">
          {reportLoading && (
            <div className="flex items-center justify-center h-full min-h-[360px]">
              <div className="text-center space-y-2">
                <RiLoader4Line size={24} className="animate-spin mx-auto text-primary" />
                <p className="text-xs text-muted-foreground">Generating report...</p>
              </div>
            </div>
          )}
          {!reportLoading && !currentReport && (
            <div className="flex items-center justify-center h-full min-h-[360px]">
              <div className="text-center space-y-2">
                <RiFileChartLine size={24} className="mx-auto text-muted-foreground" />
                <p className="text-xs text-muted-foreground">No report generated. Click Generate Report to create your first summary.</p>
              </div>
            </div>
          )}
          {!reportLoading && currentReport && (
            <div className="space-y-4">
              <div className="flex items-center gap-2 mb-3">
                <span className="text-[10px] bg-primary/15 text-primary px-1.5 py-0.5 rounded-sm uppercase font-medium">{currentReport.report_type || reportType}</span>
                <span className="text-[10px] text-muted-foreground">{currentReport.report_period || reportDate}</span>
              </div>
              {['executive_summary', 'key_metrics', 'performance_analysis', 'risk_events', 'pair_analysis', 'recommendations'].map(key =>
                currentReport[key] ? (
                  <div key={key}>
                    <h4 className="text-[11px] text-muted-foreground uppercase tracking-wider mb-1 font-medium">{key.replace(/_/g, ' ')}</h4>
                    <p className="text-xs text-card-foreground leading-relaxed whitespace-pre-wrap">{currentReport[key]}</p>
                  </div>
                ) : null
              )}
            </div>
          )}
        </div>

        <div className="space-y-3">
          <div className="border border-border bg-card rounded-sm p-3">
            <h4 className="text-[11px] text-muted-foreground uppercase tracking-wider mb-2 flex items-center gap-1">
              <RiCalendarScheduleLine size={12} /> Daily Auto-Report
            </h4>
            <div className="space-y-2 text-[11px]">
              <div className="flex justify-between items-center">
                <span className="text-muted-foreground">Status</span>
                <span className={cn('px-1.5 py-0.5 rounded-sm text-[10px] font-medium', scheduleActive ? 'bg-[hsl(160,70%,45%)]/15 text-[hsl(160,70%,45%)]' : 'bg-[hsl(35,85%,55%)]/15 text-[hsl(35,85%,55%)]')}>{scheduleActive ? 'Active' : 'Paused'}</span>
              </div>
              <div className="flex justify-between"><span className="text-muted-foreground">Schedule</span><span className="font-mono">Daily at 00:05 UTC</span></div>
              <div className="flex justify-between"><span className="text-muted-foreground">Next Run</span><span className="font-mono text-[10px]">Tomorrow 00:05 UTC</span></div>
              <button
                onClick={handleToggleSchedule}
                disabled={scheduleLoading}
                className={cn('w-full py-1.5 rounded-sm text-xs font-medium flex items-center justify-center gap-1 transition-colors', scheduleActive ? 'bg-[hsl(35,85%,55%)]/15 text-[hsl(35,85%,55%)] hover:bg-[hsl(35,85%,55%)]/25' : 'bg-[hsl(160,70%,45%)]/15 text-[hsl(160,70%,45%)] hover:bg-[hsl(160,70%,45%)]/25')}
              >
                {scheduleLoading ? <RiLoader4Line size={12} className="animate-spin" /> : scheduleActive ? <><RiPauseLine size={12} /> Pause Schedule</> : <><RiPlayCircleLine size={12} /> Resume Schedule</>}
              </button>
            </div>
          </div>

          <div className="border border-border bg-card rounded-sm p-3">
            <h4 className="text-[11px] text-muted-foreground uppercase tracking-wider mb-2">Report History</h4>
            <div className="space-y-1">
              {Array.isArray(reportHistory) && reportHistory.map(r => (
                <div key={r.id} className="flex items-center justify-between text-[11px] py-1.5 border-b border-border/30 cursor-pointer hover:bg-secondary/20 px-1 rounded-sm transition-colors" onClick={() => { if (r.data) setCurrentReport(r.data) }}>
                  <div>
                    <span className="font-mono">{r.date}</span>
                    <span className="text-[10px] text-muted-foreground ml-1">({r.type})</span>
                  </div>
                  <RiEyeLine size={12} className="text-muted-foreground" />
                </div>
              ))}
              {(!Array.isArray(reportHistory) || reportHistory.length === 0) && <p className="text-[10px] text-muted-foreground">No reports yet</p>}
            </div>
          </div>
        </div>
      </div>
    </div>
  )

  // ─── SETTINGS ──────────────────────────────────────────
  const renderSettings = () => (
    <div className="space-y-3 max-w-3xl">
      <h2 className="text-sm font-semibold">Settings</h2>

      <div className="border border-border bg-card rounded-sm p-4 space-y-3">
        <h3 className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Scanner Settings</h3>
        <SliderInput label="Profit Threshold" value={settings.profitThreshold} onChange={v => setSettings(s => ({ ...s, profitThreshold: v }))} min={5} max={50} unit=" bps" />
        <SliderInput label="Latency Penalty" value={settings.latencyPenalty} onChange={v => setSettings(s => ({ ...s, latencyPenalty: v }))} min={1} max={10} unit=" ms" />
        <SliderInput label="Slippage Buffer" value={settings.slippageBuffer} onChange={v => setSettings(s => ({ ...s, slippageBuffer: v }))} min={5} max={20} unit=" bps" />
        <SliderInput label="Scan Interval" value={settings.scanInterval} onChange={v => setSettings(s => ({ ...s, scanInterval: v }))} min={1} max={30} unit=" s" />
      </div>

      <div className="border border-border bg-card rounded-sm p-4 space-y-3">
        <h3 className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Risk Controls</h3>
        <SliderInput label="Max Trade Size" value={settings.maxTradeSize} onChange={v => setSettings(s => ({ ...s, maxTradeSize: v }))} min={1} max={10} unit="%" />
        <div className="space-y-1">
          <span className="text-[11px] text-muted-foreground">Absolute Cap ($)</span>
          <input type="number" value={settings.absoluteCap} onChange={e => setSettings(s => ({ ...s, absoluteCap: Number(e.target.value) }))} className="w-full bg-input border border-border rounded-sm px-2 py-1 text-xs font-mono text-foreground" />
        </div>
        <SliderInput label="Cooldown" value={settings.cooldown} onChange={v => setSettings(s => ({ ...s, cooldown: v }))} min={5} max={300} unit=" s" />
        <SliderInput label="Daily Stop-Loss" value={settings.dailyStopLoss} onChange={v => setSettings(s => ({ ...s, dailyStopLoss: v }))} min={1} max={10} unit="%" />
        <SliderInput label="Daily Take-Profit" value={settings.dailyTakeProfit} onChange={v => setSettings(s => ({ ...s, dailyTakeProfit: v }))} min={5} max={50} unit="%" />
      </div>

      <div className="border border-border bg-card rounded-sm p-4 space-y-3">
        <h3 className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Token Pairs</h3>
        <div className="space-y-2">
          {Array.isArray(settings.pairs) && settings.pairs.map((pair, idx) => (
            <div key={idx} className="flex items-center justify-between py-1.5 border-b border-border/30">
              <div>
                <span className="text-xs font-mono">{pair.label}</span>
                <span className="text-[10px] text-muted-foreground ml-2 hidden sm:inline">{pair.mint.slice(0, 8)}...</span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => {
                    const updated = [...settings.pairs]
                    updated[idx] = { ...updated[idx], enabled: !updated[idx].enabled }
                    setSettings(s => ({ ...s, pairs: updated }))
                  }}
                  className={cn('w-8 h-4 rounded-full relative transition-colors', pair.enabled ? 'bg-[hsl(160,70%,45%)]' : 'bg-muted')}
                >
                  <span className={cn('absolute top-0.5 w-3 h-3 rounded-full bg-white transition-transform', pair.enabled ? 'left-4' : 'left-0.5')} />
                </button>
                <button onClick={() => setSettings(s => ({ ...s, pairs: s.pairs.filter((_, i) => i !== idx) }))} className="text-muted-foreground hover:text-destructive transition-colors"><RiDeleteBinLine size={14} /></button>
              </div>
            </div>
          ))}
        </div>
        <div className="flex gap-2">
          <input value={newPairMint} onChange={e => setNewPairMint(e.target.value)} placeholder="Token mint address..." className="flex-1 bg-input border border-border rounded-sm px-2 py-1 text-xs text-foreground placeholder:text-muted-foreground" />
          <button onClick={() => {
            if (newPairMint.trim()) {
              setSettings(s => ({ ...s, pairs: [...s.pairs, { mint: newPairMint.trim(), label: `${newPairMint.slice(0, 4)}.../${newPairMint.slice(-4)}`, enabled: true }] }))
              setNewPairMint('')
            }
          }} className="px-2 py-1 bg-primary text-primary-foreground rounded-sm text-xs flex items-center gap-1 hover:opacity-90 transition-opacity"><RiAddLine size={12} /> Add</button>
        </div>
      </div>

      <div className="border border-border bg-card rounded-sm p-4 space-y-3">
        <h3 className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Paper Balance</h3>
        <div className="space-y-1">
          <span className="text-[11px] text-muted-foreground">Starting Balance ($)</span>
          <input type="number" value={settings.startingBalance} onChange={e => setSettings(s => ({ ...s, startingBalance: Number(e.target.value) }))} min={1000} max={100000} className="w-full bg-input border border-border rounded-sm px-2 py-1 text-xs font-mono text-foreground" />
        </div>
        <div className="flex items-center justify-between">
          <span className="text-[11px] text-muted-foreground">Daily Top-up</span>
          <button onClick={() => setSettings(s => ({ ...s, dailyTopUp: !s.dailyTopUp }))} className={cn('w-8 h-4 rounded-full relative transition-colors', settings.dailyTopUp ? 'bg-[hsl(160,70%,45%)]' : 'bg-muted')}>
            <span className={cn('absolute top-0.5 w-3 h-3 rounded-full bg-white transition-transform', settings.dailyTopUp ? 'left-4' : 'left-0.5')} />
          </button>
        </div>
        {settings.dailyTopUp && (
          <div className="space-y-1">
            <span className="text-[11px] text-muted-foreground">Top-up Amount ($)</span>
            <input type="number" value={settings.dailyTopUpAmount} onChange={e => setSettings(s => ({ ...s, dailyTopUpAmount: Number(e.target.value) }))} className="w-full bg-input border border-border rounded-sm px-2 py-1 text-xs font-mono text-foreground" />
          </div>
        )}
      </div>

      <div className="border border-border bg-card rounded-sm p-4 space-y-3">
        <h3 className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Alerts Configuration</h3>
        <div className="space-y-2">
          <div className="space-y-1">
            <span className="text-[11px] text-muted-foreground">Telegram Bot Token</span>
            <input type="password" value={settings.telegramBotToken} onChange={e => setSettings(s => ({ ...s, telegramBotToken: e.target.value }))} placeholder="Enter bot token..." className="w-full bg-input border border-border rounded-sm px-2 py-1 text-xs text-foreground placeholder:text-muted-foreground" />
          </div>
          <div className="space-y-1">
            <span className="text-[11px] text-muted-foreground">Telegram Chat ID</span>
            <input type="text" value={settings.telegramChatId} onChange={e => setSettings(s => ({ ...s, telegramChatId: e.target.value }))} placeholder="Enter chat ID..." className="w-full bg-input border border-border rounded-sm px-2 py-1 text-xs text-foreground placeholder:text-muted-foreground" />
          </div>
          <div className="space-y-1">
            <span className="text-[11px] text-muted-foreground">Discord Webhook URL</span>
            <input type="text" value={settings.discordWebhookUrl} onChange={e => setSettings(s => ({ ...s, discordWebhookUrl: e.target.value }))} placeholder="https://discord.com/api/webhooks/..." className="w-full bg-input border border-border rounded-sm px-2 py-1 text-xs text-foreground placeholder:text-muted-foreground" />
          </div>
        </div>

        <div className="space-y-2 pt-2">
          <span className="text-[11px] text-muted-foreground">Alert Types</span>
          {Object.entries(settings.alertTypes).map(([type, enabled]) => (
            <div key={type} className="flex items-center justify-between py-0.5">
              <span className="text-[11px]">{type}</span>
              <button onClick={() => setSettings(s => ({ ...s, alertTypes: { ...s.alertTypes, [type]: !enabled } }))} className={cn('w-8 h-4 rounded-full relative transition-colors', enabled ? 'bg-[hsl(160,70%,45%)]' : 'bg-muted')}>
                <span className={cn('absolute top-0.5 w-3 h-3 rounded-full bg-white transition-transform', enabled ? 'left-4' : 'left-0.5')} />
              </button>
            </div>
          ))}
        </div>

        <SliderInput label="Rate Limit Interval" value={settings.rateLimitInterval} onChange={v => setSettings(s => ({ ...s, rateLimitInterval: v }))} min={30} max={300} unit=" s" />
      </div>

      <div className="flex items-center gap-3">
        <button onClick={() => { setSettingsSaved(true); setTimeout(() => setSettingsSaved(false), 3000) }} className="px-4 py-2 bg-primary text-primary-foreground rounded-sm text-sm font-medium hover:opacity-90 transition-opacity">
          Save Settings
        </button>
        {settingsSaved && <span className="text-xs text-[hsl(160,70%,45%)] flex items-center gap-1"><RiCheckLine size={14} /> Settings saved successfully</span>}
      </div>
    </div>
  )

  // ─── MAIN LAYOUT ───────────────────────────────────────
  return (
    <div className="flex h-screen bg-background text-foreground overflow-hidden">
      {/* Sidebar */}
      <aside className={cn('flex flex-col bg-[hsl(220,24%,8%)] border-r border-[hsl(220,18%,15%)] transition-all duration-200 shrink-0', sidebarOpen ? 'w-48' : 'w-12')}>
        <div className="flex items-center gap-2 px-3 py-3 border-b border-[hsl(220,18%,15%)]">
          <div className="w-6 h-6 rounded-sm bg-primary flex items-center justify-center shrink-0">
            <RiExchangeLine size={14} className="text-primary-foreground" />
          </div>
          {sidebarOpen && <span className="text-sm font-semibold tracking-tight">SolArb</span>}
        </div>

        <nav className="flex-1 py-2 space-y-0.5 px-1.5">
          {navItems.map(item => (
            <button
              key={item.id}
              onClick={() => setScreen(item.id)}
              className={cn(
                'w-full flex items-center gap-2 px-2 py-1.5 rounded-sm text-xs transition-colors',
                screen === item.id ? 'bg-[hsl(220,80%,55%)]/15 text-[hsl(220,80%,55%)]' : 'text-[hsl(220,15%,85%)] hover:bg-[hsl(220,15%,15%)]'
              )}
            >
              {item.icon}
              {sidebarOpen && <span>{item.label}</span>}
            </button>
          ))}
        </nav>

        <div className="border-t border-[hsl(220,18%,15%)] px-3 py-2">
          {sidebarOpen && (
            <div className="text-[10px] text-muted-foreground mb-1">
              <div>Paper Balance</div>
              <div className="font-mono text-sm text-foreground">${paperBalance.toFixed(2)}</div>
            </div>
          )}
          <button onClick={() => setSidebarOpen(!sidebarOpen)} className="text-muted-foreground hover:text-foreground transition-colors">
            {sidebarOpen ? <RiMenuFoldLine size={16} /> : <RiMenuUnfoldLine size={16} />}
          </button>
        </div>
      </aside>

      {/* Main */}
      <div className="flex-1 flex flex-col overflow-hidden">
        <header className="flex items-center justify-between px-4 py-2 bg-card border-b border-border shrink-0">
          <div className="flex items-center gap-3">
            <div className="flex items-center gap-1.5 text-xs">
              <span className="w-2 h-2 rounded-full bg-[hsl(160,70%,45%)]" />
              <span className="text-muted-foreground">API</span>
            </div>
            <span className={cn('px-1.5 py-0.5 rounded-sm text-[10px] font-medium uppercase', botActive ? 'bg-[hsl(160,70%,45%)]/15 text-[hsl(160,70%,45%)]' : 'bg-[hsl(0,75%,55%)]/15 text-[hsl(0,75%,55%)]')}>
              {botActive ? 'Active' : 'Paused'}
            </span>
          </div>
          <div className="flex items-center gap-4">
            <div className="text-right hidden sm:block">
              <div className="text-[10px] text-muted-foreground">Paper Balance</div>
              <div className="text-sm font-mono font-semibold">${paperBalance.toFixed(2)}</div>
            </div>
            <button
              onClick={() => setBotActive(prev => !prev)}
              className={cn(
                'flex items-center gap-1.5 px-3 py-1.5 rounded-sm text-xs font-medium transition-colors',
                botActive ? 'bg-[hsl(0,75%,55%)] text-white hover:bg-[hsl(0,75%,48%)]' : 'bg-[hsl(160,70%,45%)] text-white hover:bg-[hsl(160,70%,38%)]'
              )}
            >
              {botActive ? <><RiStopCircleLine size={14} /> Emergency Stop</> : <><RiPlayCircleLine size={14} /> Resume Bot</>}
            </button>
          </div>
        </header>

        <main className="flex-1 overflow-y-auto p-4">
          {screen === 'dashboard' && renderDashboard()}
          {screen === 'opportunities' && renderOpportunities()}
          {screen === 'reports' && renderReports()}
          {screen === 'settings' && renderSettings()}
        </main>
      </div>

      {selectedTrade && renderTradeDetail()}
    </div>
  )
}

import { toDisplayDate } from './utils/dateParser.js'

// 初始展示月份按 UTC+8 的“今天”确定
const initialToday = toDisplayDate()

const appState = {
  meetings: [],
  total: 0,
  calYear: initialToday.getUTCFullYear(),
  calMonth: initialToday.getUTCMonth(),
  firstMeetingYear: null,
  firstMeetingDate: null,
  subscriptions: [],
  accounts: [],
  maxAccounts: 2,
  currentUser: null
}

export function getState() {
  return appState
}

export function setState(updates) {
  Object.assign(appState, updates)
}

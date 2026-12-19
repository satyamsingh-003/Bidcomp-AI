/**
 * BidCompAI — Centralized Reactive State Manager
 * Persisted in localStorage key: bidcomp_state_v1
 */

const STATE_KEY = 'bidcomp_state_v1';

const DEFAULT_STATE = {
  currentUser: null,
  onboardingSimulationMode: true,

  companyProfile: {
    id: 'cp_demo_001',
    companyName: 'Sharma Tech Solutions Pvt. Ltd.',
    cin: 'U72900DL2019PTC352741',
    pan: 'AABCS1429B',
    gstin: '07AABCS1429B1ZX',
    udyamNumber: 'UDYAM-DL-01-0023456',
    registeredAddress: '412, Okhla Industrial Estate, Phase-III, New Delhi – 110020',
    annualTurnover: { fy2122: 6200000, fy2223: 8750000, fy2324: 11400000 },
    msmeCategory: 'Micro',
    emdExemptionEligible: true,
    documents: ['pan_card.pdf', 'gstin_cert.pdf', 'udyam_cert.pdf', 'itr_3yr.pdf', 'bank_statement.pdf'],
    isProfileComplete: true
  },

  vaultDocs: [
    {
      id: 'doc_001',
      name: 'GST Registration Certificate',
      fileName: 'GST_Registration.pdf',
      fileSize: '1.2 MB',
      type: 'GSTIN',
      category: 'GST Certificate',
      number: '07AABCS1429B1ZX',
      status: 'verified',
      issueDate: '2019-04-01',
      expiryDate: null,
      uploadedAt: '2024-01-15',
      verifiedAt: '2024-01-15T10:24:05Z',
      panMatch: true,
      entityName: 'Sharma Tech Solutions Pvt. Ltd.',
      sha256: 'a3f8c2d1e9b04756f2a1c3d8e9f04b2c1a3d5e7f9b2c4d6e8f0a1b3c5d7e9f1'
    },
    {
      id: 'doc_002',
      name: 'ISO 9001:2015 Certificate',
      fileName: 'ISO_9001_2015.pdf',
      fileSize: '2.4 MB',
      type: 'ISO',
      category: 'ISO 9001 Certificate',
      number: 'ISO/IND/2021/QMS/8847',
      status: 'expiring_soon',
      issueDate: '2021-08-15',
      expiryDate: '2024-08-14',
      uploadedAt: '2021-08-20',
      verifiedAt: '2021-08-20T14:30:00Z',
      panMatch: true,
      entityName: 'Sharma Tech Solutions Pvt. Ltd.',
      sha256: 'b4e9d3c2f0a1b5e8d2c4f6a0b2d4f6a8c0d2e4f6a8b0c2d4e6f8a0b2c4d6e8f0'
    },
    {
      id: 'doc_003',
      name: 'PAN Card',
      fileName: 'PAN_Card_Corporate.pdf',
      fileSize: '420 KB',
      type: 'PAN',
      category: 'PAN Card',
      number: 'AABCS1429B',
      status: 'verified',
      issueDate: '2019-01-10',
      expiryDate: null,
      uploadedAt: '2024-01-15',
      verifiedAt: '2024-01-15T10:23:11Z',
      panMatch: true,
      entityName: 'Sharma Tech Solutions Pvt. Ltd.',
      sha256: 'c5f0e4d3a2b1c6f9e3d5a7b1c3e5a7c9d1e3f5a7b9c1d3e5f7a9b1c3d5e7f9a1'
    },
    {
      id: 'doc_004',
      name: 'Audited Turnover Sheet FY 2024-26',
      fileName: 'CA_Audited_Turnover_FY24-26.pdf',
      fileSize: '4.5 MB',
      type: 'ITR',
      category: 'Audited Turnover Sheet',
      number: 'CA/CERT/2024/SHARMA/0091',
      status: 'verified',
      issueDate: '2024-09-15',
      expiryDate: null,
      uploadedAt: '2024-09-20',
      verifiedAt: '2024-09-20T11:00:00Z',
      panMatch: true,
      entityName: 'Sharma Tech Solutions Pvt. Ltd.',
      sha256: 'd6a1f5e4b3c2d7a0f4e6b8c0d2f4a6c8e0f2a4c6e8b0d2f4a6b8c0e2f4a6b8c0'
    },
    {
      id: 'doc_005',
      name: 'Udyam MSME Certificate',
      fileName: 'Udyam_MSME_Registration.pdf',
      fileSize: '1.8 MB',
      type: 'UDYAM',
      category: 'Udyam MSME Certificate',
      number: 'UDYAM-DL-01-0023456',
      status: 'verified',
      issueDate: '2020-07-01',
      expiryDate: '2027-03-31',
      uploadedAt: '2024-01-16',
      verifiedAt: '2024-01-16T09:11:30Z',
      panMatch: true,
      entityName: 'Sharma Tech Solutions Pvt. Ltd.',
      msmeCategory: 'Micro',
      emdExempt: true,
      sha256: 'e7b2a6f5c4d3e8b1a5f7c9d1e3f5b7d9f1b3d5f7a9c1e3f5b7d9a1c3e5f7b9d1'
    }
  ],

  audits: [
    { id: 'aud_001', bidTitle: 'Supply of Office Stationery – MoHFW GeM Tender', gemBidId: 'GEM/2024/B/4521389', status: 'compliant', score: 94, createdAt: '2024-05-10T08:30:00Z', clauses: 18, passed: 17, failed: 0, warnings: 1 },
    { id: 'aud_002', bidTitle: 'IT Equipment Procurement – NIC Tender', gemBidId: 'GEM/2024/B/4498201', status: 'warning', score: 78, createdAt: '2024-04-22T14:15:00Z', clauses: 24, passed: 19, failed: 2, warnings: 3 },
    { id: 'aud_003', bidTitle: 'Furniture Supply – CPWD Tender', gemBidId: 'GEM/2024/B/4387654', status: 'compliant', score: 100, createdAt: '2024-03-05T10:00:00Z', clauses: 12, passed: 12, failed: 0, warnings: 0 }
  ],

  buyerEvaluations: [
    { id: 'eval_001', department: 'Ministry of Health & Family Welfare', tender: 'Medical Supplies Q1 2024', totalBids: 14, verifiedBids: 11, flaggedBids: 3, status: 'evaluation_complete', createdAt: '2024-05-01' },
    { id: 'eval_002', department: 'National Informatics Centre', tender: 'Software Licenses & IT Infrastructure 2024', totalBids: 8, verifiedBids: 7, flaggedBids: 1, status: 'in_progress', createdAt: '2024-05-12' }
  ]
};

// ── Core State API ──────────────────────────────────────────────────────────

function loadState() {
  try {
    const raw = localStorage.getItem(STATE_KEY);
    if (!raw) return { ...DEFAULT_STATE };
    const saved = JSON.parse(raw);
    return { ...DEFAULT_STATE, ...saved };
  } catch {
    return { ...DEFAULT_STATE };
  }
}

function saveState(state) {
  try {
    localStorage.setItem(STATE_KEY, JSON.stringify(state));
  } catch (e) {
    console.warn('BidCompAI: Could not persist state', e);
  }
}

// Singleton state object
let _state = loadState();

const AppState = {
  get: () => _state,

  set(partial) {
    _state = { ..._state, ...partial };
    saveState(_state);
    this._notify();
  },

  _listeners: [],
  subscribe(fn) {
    this._listeners.push(fn);
    return () => { this._listeners = this._listeners.filter(l => l !== fn); };
  },
  _notify() {
    this._listeners.forEach(fn => fn(_state));
  },

  // ── Auth helpers ──────────────────────────────────────────────────────────

  loginUser(email, password, role) {
    // Simple demo credential check
    const validCredentials = {
      'bidder@demo.com': { password: 'Demo@1234', role: 'bidder' },
      'buyer@demo.com': { password: 'Demo@1234', role: 'buyer' }
    };
    const cred = validCredentials[email.toLowerCase()];
    if (!cred || cred.password !== password || cred.role !== role) {
      return { success: false, error: 'Invalid credentials. Try the Demo Login buttons below.' };
    }
    const user = {
      id: `usr_${Date.now()}`,
      name: role === 'bidder' ? 'Rahul Sharma' : 'Priya Verma',
      email,
      role,
      isProfileComplete: true
    };
    this.set({ currentUser: user });
    return { success: true, user };
  },

  registerUser(name, email, password, role) {
    const user = {
      id: `usr_${Date.now()}`,
      name,
      email,
      role,
      isProfileComplete: false
    };
    this.set({ currentUser: user });
    return { success: true, user };
  },

  loginAsDemoBidder(simulateFirstTime = true) {
    const user = {
      id: 'usr_demo_bidder',
      name: 'Rahul Sharma',
      email: 'rahul@sharmatech.in',
      role: 'bidder',
      isProfileComplete: !simulateFirstTime
    };
    this.set({ currentUser: user, onboardingSimulationMode: simulateFirstTime });
    return { success: true, user };
  },

  loginAsDemoBuyer() {
    const user = {
      id: 'usr_demo_buyer',
      name: 'Priya Verma',
      email: 'priya.verma@nic.gov.in',
      role: 'buyer',
      isProfileComplete: true
    };
    this.set({ currentUser: user });
    return { success: true, user };
  },

  logoutUser() {
    this.set({ currentUser: null });
  },

  isLoggedIn() {
    return !!_state.currentUser;
  },

  getCurrentUser() {
    return _state.currentUser;
  },

  // ── Vault helpers ─────────────────────────────────────────────────────────

  updateVaultDoc(docId, patch) {
    const docs = (_state.vaultDocs || []).map(d =>
      d.id === docId ? { ...d, ...patch } : d
    );
    this.set({ vaultDocs: docs });
    return docs.find(d => d.id === docId);
  },

  addVaultDoc(doc) {
    const docs = [doc, ...(_state.vaultDocs || [])];
    this.set({ vaultDocs: docs });
    return doc;
  },

  getExpiringCount() {
    return (_state.vaultDocs || []).filter(d => d.status === 'expiring_soon').length;
  },

  getUdyamDoc() {
    return (_state.vaultDocs || []).find(d => d.type === 'UDYAM' && d.status === 'verified');
  }
};

// Make globally available
window.AppState = AppState;

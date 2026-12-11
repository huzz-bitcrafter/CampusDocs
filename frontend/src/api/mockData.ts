import type {
  Conversation,
  DocumentItem,
  DocumentPageContent,
  MediaArtifact,
  Message,
  User,
  Workspace,
} from '../types/api';

const NOW = new Date('2026-12-11T12:20:00Z');
const minsAgo = (m: number) => new Date(NOW.getTime() - m * 60_000).toISOString();
const hoursAgo = (h: number) => new Date(NOW.getTime() - h * 3_600_000).toISOString();
const daysAgo = (d: number) => new Date(NOW.getTime() - d * 86_400_000).toISOString();

export const DEMO_USER: User = {
  id: 'usr_ananya_01',
  email: 'ananya.sharma@campus.edu',
  full_name: 'Ananya Sharma',
  department: 'Electronics & Communication Engineering',
  semester: 'Semester 7 · B.Tech',
  created_at: daysAgo(45),
};

export const INITIAL_WORKSPACES: Workspace[] = [
  // Recent Workspaces (Row 1 + Row 2 — 8 semester subject workspaces)
  {
    id: 'ws_ece_sem4',
    user_id: DEMO_USER.id,
    name: 'ECE Semester 4',
    subject_code: 'EC401',
    description: 'Analog communication systems, electromagnetic theory, microprocessors, and lab records.',
    doc_count: 17,
    max_docs: 50,
    icon: 'scroll',
    is_featured: false,
    created_at: '2026-05-02T09:00:00Z',
    updated_at: '2026-06-26T14:20:00Z',
    linked_workspace_id: 'ws_cn_cs302',
  },
  {
    id: 'ws_cn_cs302',
    user_id: DEMO_USER.id,
    name: '6th Semester — Computer Networks',
    subject_code: 'CS302',
    description: 'Transport layer protocols, TCP congestion control, routing algorithms, and Wireshark lab manuals.',
    doc_count: 32,
    max_docs: 50,
    icon: 'satellite',
    is_featured: false,
    created_at: '2026-04-18T10:00:00Z',
    updated_at: '2026-06-22T16:45:00Z',
  },
  {
    id: 'ws_dbms_cs304',
    user_id: DEMO_USER.id,
    name: 'DBMS & SQL Query Optimization',
    subject_code: 'CS304',
    description: 'Relational algebra, BCNF normalization, B+ Tree indexing, ACID properties, and concurrency control.',
    doc_count: 12,
    max_docs: 50,
    icon: 'rocket',
    is_featured: false,
    created_at: '2026-03-14T11:30:00Z',
    updated_at: '2026-04-06T12:15:00Z',
  },
  {
    id: 'ws_os_cs306',
    user_id: DEMO_USER.id,
    name: '(EXAM READY ANS) Operating Systems',
    subject_code: 'CS306',
    description: 'CPU scheduling, Banker’s deadlock avoidance, virtual memory paging, and POSIX synchronization.',
    doc_count: 0,
    max_docs: 50,
    icon: 'matrix',
    is_featured: false,
    created_at: '2026-05-10T08:00:00Z',
    updated_at: '2026-06-22T09:10:00Z',
  },
  {
    id: 'ws_viva_prep',
    user_id: DEMO_USER.id,
    name: 'Explainer Video & Viva Prep',
    subject_code: 'EC701',
    description: 'Final-year project presentation scripts, storyboard slides, and oral defense Q&A sheets.',
    doc_count: 7,
    max_docs: 50,
    icon: 'clapper',
    is_featured: false,
    created_at: '2026-05-20T13:00:00Z',
    updated_at: '2026-06-06T18:30:00Z',
    linked_workspace_id: 'ws_cn_cs302',
  },
  {
    id: 'ws_digital_elec',
    user_id: DEMO_USER.id,
    name: 'Digital Electronics',
    subject_code: 'EC302',
    description: 'Boolean algebra, Karnaugh maps, sequential FSM synthesis, and Verilog HDL lab assignments.',
    doc_count: 14,
    max_docs: 50,
    icon: 'circuit',
    is_featured: false,
    is_archived: true,
    created_at: '2026-02-11T09:00:00Z',
    updated_at: '2026-05-18T11:00:00Z',
    linked_workspace_id: 'ws_cn_cs302',
  },
  {
    id: 'ws_signals_sys',
    user_id: DEMO_USER.id,
    name: 'Signals & Systems',
    subject_code: 'EC404',
    description: 'Continuous & discrete LTI systems, Fourier transforms, Laplace stability, and Z-transform proofs.',
    doc_count: 9,
    max_docs: 50,
    icon: 'waveform',
    is_featured: false,
    is_archived: true,
    created_at: '2026-02-20T10:15:00Z',
    updated_at: '2026-05-11T15:20:00Z',
    linked_workspace_id: 'ws_dbms_cs304',
  },
  {
    id: 'ws_eng_math',
    user_id: DEMO_USER.id,
    name: 'Engineering Mathematics',
    subject_code: 'MA202',
    description: 'Linear algebra eigenvalues, probability distributions, partial differential equations, and numerical methods.',
    doc_count: 21,
    max_docs: 50,
    icon: 'sigma',
    is_featured: false,
    is_archived: true,
    created_at: '2026-01-19T08:45:00Z',
    updated_at: '2026-04-28T10:05:00Z',
    linked_workspace_id: 'ws_os_cs306',
  },

  // Featured Academic Reference Packs
  {
    id: 'ws_feat_cn_pack',
    user_id: DEMO_USER.id,
    name: 'Computer Networks & TCP/IP Reference Pack',
    subject_code: 'CS302',
    description: 'Curated RFC digests, TCP Tahoe/Reno congestion proofs, and university lecture notes.',
    doc_count: 17,
    max_docs: 50,
    is_featured: true,
    publisher: 'ECE Dept · Prof. Nair',
    cover_variant: 'networks',
    created_at: '2026-08-01T10:00:00Z',
    updated_at: '2026-08-24T12:00:00Z',
    linked_workspace_id: 'ws_cn_cs302',
  },
  {
    id: 'ws_feat_dbms_pack',
    user_id: DEMO_USER.id,
    name: 'DBMS Internals & Transaction Recovery',
    subject_code: 'CS304',
    description: 'ARIES write-ahead logging, B+ tree concurrency protocols, and query planner cost models.',
    doc_count: 50,
    max_docs: 50,
    is_featured: true,
    publisher: 'IEEE Computer Society',
    cover_variant: 'dbms',
    created_at: '2026-02-15T10:00:00Z',
    updated_at: '2026-03-05T12:00:00Z',
    linked_workspace_id: 'ws_dbms_cs304',
  },
  {
    id: 'ws_feat_dsp_pack',
    user_id: DEMO_USER.id,
    name: 'Digital Signal Processing Complete Notes',
    subject_code: 'EC501',
    description: 'DFT/FFT butterfly architectures, FIR/IIR Butterworth filter design, and multirate sampling.',
    doc_count: 17,
    max_docs: 50,
    is_featured: true,
    publisher: 'MIT OpenCourseWare',
    cover_variant: 'dsp',
    created_at: '2026-07-12T10:00:00Z',
    updated_at: '2026-08-24T12:00:00Z',
    linked_workspace_id: 'ws_cn_cs302',
  },
  {
    id: 'ws_feat_os_pack',
    user_id: DEMO_USER.id,
    name: 'Operating Systems Kernel & Memory Syllabus',
    subject_code: 'CS306',
    description: 'Multi-level page tables, TLB shootdowns, Linux CFS scheduling, and deadlock proofs.',
    doc_count: 33,
    max_docs: 50,
    is_featured: true,
    publisher: 'GATE CS Archive',
    cover_variant: 'os',
    created_at: '2026-09-10T10:00:00Z',
    updated_at: '2026-10-24T12:00:00Z',
    linked_workspace_id: 'ws_os_cs306',
  },
];

export const INITIAL_DOCUMENTS: DocumentItem[] = [
  // Computer Networks (CS302)
  {
    id: 'doc_cn_tcp',
    workspace_id: 'ws_cn_cs302',
    original_filename: 'Unit3_TCP.pdf',
    file_size_bytes: 2_516_582,
    page_count: 8,
    status: 'ready',
    is_selected: true,
    error_code: null,
    error_message: null,
    chunk_count: 38,
    created_at: hoursAgo(2),
    indexed_at: hoursAgo(2),
  },
  {
    id: 'doc_cn_congestion',
    workspace_id: 'ws_cn_cs302',
    original_filename: 'Lecture06_CongestionControl.pdf',
    file_size_bytes: 1_887_436,
    page_count: 6,
    status: 'ready',
    is_selected: true,
    error_code: null,
    error_message: null,
    chunk_count: 29,
    created_at: hoursAgo(5),
    indexed_at: hoursAgo(5),
  },
  {
    id: 'doc_cn_datalink',
    workspace_id: 'ws_cn_cs302',
    original_filename: 'Unit2_DataLink_Framing.pdf',
    file_size_bytes: 2_097_152,
    page_count: 5,
    status: 'ready',
    is_selected: true,
    error_code: null,
    error_message: null,
    chunk_count: 24,
    created_at: daysAgo(1),
    indexed_at: daysAgo(1),
  },
  {
    id: 'doc_cn_lab',
    workspace_id: 'ws_cn_cs302',
    original_filename: 'LabManual_Wireshark.pdf',
    file_size_bytes: 1_457_664,
    page_count: 4,
    status: 'ready',
    is_selected: true,
    error_code: null,
    error_message: null,
    chunk_count: 19,
    created_at: daysAgo(2),
    indexed_at: daysAgo(2),
  },
  {
    id: 'doc_cn_pyq',
    workspace_id: 'ws_cn_cs302',
    original_filename: 'Midterm_QuestionBank.pdf',
    file_size_bytes: 912_384,
    page_count: 4,
    status: 'low_quality_warning',
    is_selected: true,
    error_code: null,
    error_message: 'Sparse text detected on 2 of 4 pages (< 50 chars/page). Verify citations carefully.',
    chunk_count: 11,
    created_at: daysAgo(3),
    indexed_at: daysAgo(3),
  },
  {
    id: 'doc_cn_scan',
    workspace_id: 'ws_cn_cs302',
    original_filename: 'Scanned_Handwritten_Notes.pdf',
    file_size_bytes: 4_299_161,
    page_count: 12,
    status: 'failed',
    is_selected: false,
    error_code: 'PDF_SCANNED_NO_TEXT',
    error_message: 'Image-only scanned PDF detected (0 selectable text characters). Upload a text-based PDF.',
    chunk_count: 0,
    created_at: daysAgo(4),
    indexed_at: null,
  },

  // DBMS (CS304)
  {
    id: 'doc_db_norm',
    workspace_id: 'ws_dbms_cs304',
    original_filename: 'Unit2_Normalization_BCNF.pdf',
    file_size_bytes: 1_942_016,
    page_count: 5,
    status: 'ready',
    is_selected: true,
    error_code: null,
    error_message: null,
    chunk_count: 26,
    created_at: daysAgo(1),
    indexed_at: daysAgo(1),
  },
  {
    id: 'doc_db_bplus',
    workspace_id: 'ws_dbms_cs304',
    original_filename: 'Lecture09_BPlus_Trees.pdf',
    file_size_bytes: 2_310_144,
    page_count: 4,
    status: 'ready',
    is_selected: true,
    error_code: null,
    error_message: null,
    chunk_count: 22,
    created_at: daysAgo(2),
    indexed_at: daysAgo(2),
  },
  {
    id: 'doc_db_acid',
    workspace_id: 'ws_dbms_cs304',
    original_filename: 'SQL_Transactions_ACID.pdf',
    file_size_bytes: 1_618_944,
    page_count: 4,
    status: 'ready',
    is_selected: true,
    error_code: null,
    error_message: null,
    chunk_count: 18,
    created_at: daysAgo(3),
    indexed_at: daysAgo(3),
  },
  {
    id: 'doc_db_locked',
    workspace_id: 'ws_dbms_cs304',
    original_filename: 'Locked_ExamKey_2025.pdf',
    file_size_bytes: 634_880,
    page_count: 5,
    status: 'failed',
    is_selected: false,
    error_code: 'PDF_ENCRYPTED',
    error_message: 'This PDF is password-protected. Please upload an unlocked copy.',
    chunk_count: 0,
    created_at: daysAgo(5),
    indexed_at: null,
  },

  // Operating Systems (CS306)
  {
    id: 'doc_os_deadlock',
    workspace_id: 'ws_os_cs306',
    original_filename: 'Unit4_Deadlocks_Bankers.pdf',
    file_size_bytes: 1_785_856,
    page_count: 4,
    status: 'ready',
    is_selected: true,
    error_code: null,
    error_message: null,
    chunk_count: 21,
    created_at: daysAgo(1),
    indexed_at: daysAgo(1),
  },
  {
    id: 'doc_os_paging',
    workspace_id: 'ws_os_cs306',
    original_filename: 'Virtual_Memory_Paging.pdf',
    file_size_bytes: 2_621_440,
    page_count: 4,
    status: 'ready',
    is_selected: true,
    error_code: null,
    error_message: null,
    chunk_count: 27,
    created_at: daysAgo(2),
    indexed_at: daysAgo(2),
  },
  {
    id: 'doc_os_sched',
    workspace_id: 'ws_os_cs306',
    original_filename: 'CPU_Scheduling_Algos.pdf',
    file_size_bytes: 1_310_720,
    page_count: 4,
    status: 'ready',
    is_selected: true,
    error_code: null,
    error_message: null,
    chunk_count: 17,
    created_at: daysAgo(4),
    indexed_at: daysAgo(4),
  },
];

export const INITIAL_DOCUMENT_PAGES: Record<string, DocumentPageContent[]> = {
  doc_cn_tcp: [
    {
      document_id: 'doc_cn_tcp',
      file_name: 'Unit3_TCP.pdf',
      page_number: 1,
      total_pages: 8,
      course_header: 'CS302 Computer Networks · Unit 3: Transport Layer Protocols',
      section_title: '3.1 Transmission Control Protocol (TCP) Overview',
      quality_flag: 'ok',
      cleaned_text:
        'Transmission Control Protocol (TCP) is a connection-oriented, reliable, byte-stream transport protocol defined in RFC 9293. Unlike UDP, TCP guarantees in-order delivery using sequence numbers, cumulative acknowledgements, checksums, and retransmission timers.',
      paragraphs: [
        {
          id: 'tcp_p1_1',
          heading: 'Abstract & Learning Objectives',
          text: 'Transmission Control Protocol (TCP) provides reliable, full-duplex, point-to-point byte-stream delivery across an unreliable IP datagram network. Students should master TCP header fields, the three-way connection handshake, sliding window flow control, and AIMD congestion control algorithms.',
        },
        {
          id: 'tcp_p1_2',
          heading: '1. Core Services Provided by TCP',
          text: 'TCP encapsulates application byte streams into segments bounded by the Maximum Segment Size (MSS), typically 1,460 bytes over standard 1,500-byte Ethernet MTU. Each byte in the stream carries a 32-bit Sequence Number, allowing the receiver to reorder out-of-sequence packets and discard duplicates deterministically.',
        },
        {
          id: 'tcp_p1_3',
          heading: 'Key Header Control Flags',
          tableHeaders: ['Flag', 'Bit', 'Operational Purpose'],
          tableRows: [
            ['SYN', 'Bit 1', 'Synchronize initial sequence numbers (ISN) during connection setup'],
            ['ACK', 'Bit 4', 'Indicates the 32-bit Acknowledgement Number field is valid'],
            ['FIN', 'Bit 0', 'Graceful half-close indicating sender has no more data to transmit'],
            ['RST', 'Bit 2', 'Abrupt connection reset due to invalid state or closed port'],
          ],
          text: 'Control flags govern the TCP finite state machine across connection establishment, active data transfer, and four-way teardown.',
        },
      ],
    },
    {
      document_id: 'doc_cn_tcp',
      file_name: 'Unit3_TCP.pdf',
      page_number: 2,
      total_pages: 8,
      course_header: 'CS302 Computer Networks · Unit 3: Transport Layer Protocols',
      section_title: '3.2 TCP Segment Structure & Checksum Verification',
      quality_flag: 'ok',
      cleaned_text:
        'A standard TCP header is 20 bytes long without options and expands up to 60 bytes when carrying MSS, Window Scale, SACK Permitted, or Timestamp options. The 16-bit checksum covers a pseudo-header from IP, the TCP header, and payload.',
      paragraphs: [
        {
          id: 'tcp_p2_1',
          heading: '2.1 Fixed 20-Byte Segment Layout',
          text: 'Every TCP segment begins with 16-bit Source and Destination Port fields for multiplexing/demultiplexing, followed by the 32-bit Sequence Number and 32-bit Acknowledgement Number. The 4-bit Data Offset field specifies header length in 32-bit words (minimum value 5, yielding 20 bytes).',
        },
        {
          id: 'tcp_p2_2',
          heading: '2.2 Receive Window (rwnd) & Checksum',
          text: 'The 16-bit Receive Window advertises available receiver buffer space in bytes to prevent buffer overflow. End-to-end error detection uses a ones-complement checksum calculated over the IPv4/IPv6 pseudo-header, the TCP header, and application payload.',
          isCallout: true,
        },
      ],
    },
    {
      document_id: 'doc_cn_tcp',
      file_name: 'Unit3_TCP.pdf',
      page_number: 3,
      total_pages: 8,
      course_header: 'CS302 Computer Networks · Unit 3: Transport Layer Protocols',
      section_title: '3.3 Round-Trip Time (RTT) Estimation & Timeout',
      quality_flag: 'ok',
      cleaned_text:
        'TCP computes EstimatedRTT using an Exponentially Weighted Moving Average (EWMA): EstimatedRTT = (1 - alpha) * EstimatedRTT + alpha * SampleRTT with alpha = 0.125. Retransmission Timeout Interval = EstimatedRTT + 4 * DevRTT.',
      paragraphs: [
        {
          id: 'tcp_p3_1',
          heading: '3.1 Jacobson/Karels EWMA Formula',
          text: 'Because network queuing delays fluctuate rapidly, TCP avoids static timeouts. Upon receiving an unambiguous ACK (excluding retransmitted segments per Karn’s algorithm), TCP updates EstimatedRTT = (1 - α)·EstimatedRTT + α·SampleRTT where α = 0.125, and tracks variability via DevRTT = (1 - β)·DevRTT + β·|SampleRTT - EstimatedRTT| with β = 0.25.',
        },
        {
          id: 'tcp_p3_2',
          heading: '3.2 Retransmission Timeout (RTO)',
          text: 'The safety margin scales with four times the mean deviation: TimeoutInterval = EstimatedRTT + 4 × DevRTT. Whenever a timeout expires before an ACK arrives, TCP doubles the RTO (exponential backoff) to relieve persistent network congestion.',
          isCallout: true,
        },
      ],
    },
    {
      document_id: 'doc_cn_tcp',
      file_name: 'Unit3_TCP.pdf',
      page_number: 4,
      total_pages: 8,
      course_header: 'CS302 Computer Networks · Unit 3: Transport Layer Protocols',
      section_title: '3.4 TCP Three-Way Handshake & Connection Establishment',
      quality_flag: 'ok',
      cleaned_text:
        'TCP establishes a reliable full-duplex connection using a three-way handshake (SYN, SYN-ACK, ACK). First, the client sends a SYN segment with a randomized Initial Sequence Number (ISN = x). Second, the server allocates buffers and replies with SYN-ACK (seq = y, ack = x + 1). Third, the client sends ACK (ack = y + 1), moving both endpoints to ESTABLISHED.',
      paragraphs: [
        {
          id: 'tcp_p4_1',
          heading: '4.1 Three-Way Handshake Mechanics',
          text: 'TCP establishes a reliable full-duplex connection using a three-way handshake (SYN, SYN-ACK, ACK) to synchronize sequence numbers and negotiate MSS parameters before transferring application data. First, the client transitions from CLOSED to SYN_SENT and transmits a SYN segment carrying a randomized Initial Sequence Number (ISN = x) to prevent sequence prediction attacks.',
        },
        {
          id: 'tcp_p4_2',
          heading: 'Sequence Exchange Diagram',
          diagramLines: [
            'Client (Host A)                                  Server (Host B)',
            '  | --- [1] SYN (seq = x) -----------------------> |  LISTEN -> SYN_RCVD',
            '  | <-- [2] SYN-ACK (seq = y, ack = x + 1) ------- |  Allocate buffers',
            '  | --- [3] ACK (seq = x + 1, ack = y + 1) ------> |  ESTABLISHED',
            '  | <======== Bidirectional Byte Stream =========> |',
          ],
          text: 'Second, the server allocates TCP send/receive buffers and responds with a SYN-ACK segment (seq = y, ack = x + 1). Third, the client replies with an ACK segment (ack = y + 1), which may already piggyback initial application payload, moving both endpoints into the ESTABLISHED state.',
        },
        {
          id: 'tcp_p4_3',
          heading: '4.2 SYN Flood Vulnerability & SYN Cookies',
          text: 'Because the server normally allocates state upon receiving Step 1 (SYN), attackers can exhaust the half-open connection queue via SYN flooding. Modern kernels mitigate this with SYN cookies: encoding connection parameters into a cryptographic hash ISN y so no server memory is allocated until Step 3 (ACK) returns.',
          isCallout: true,
        },
      ],
    },
    {
      document_id: 'doc_cn_tcp',
      file_name: 'Unit3_TCP.pdf',
      page_number: 5,
      total_pages: 8,
      course_header: 'CS302 Computer Networks · Unit 3: Transport Layer Protocols',
      section_title: '3.5 Sliding Window Flow Control',
      quality_flag: 'ok',
      cleaned_text:
        'Flow control prevents a fast sender from overwhelming a slow receiver’s socket buffer. The receiver continuously advertises rwnd = RcvBuffer - (LastByteRcvd - LastByteRead). The sender enforces LastByteSent - LastByteAcked <= rwnd at all times.',
      paragraphs: [
        {
          id: 'tcp_p5_1',
          heading: '5.1 Receiver Advertised Window (rwnd)',
          text: 'Flow control matches the sender’s transmission rate to the rate at which the receiving application drains its socket buffer. The receiver continuously calculates rwnd = RcvBuffer − (LastByteRcvd − LastByteRead) and places rwnd into the TCP header of every outgoing segment.',
        },
        {
          id: 'tcp_p5_2',
          heading: '5.2 Zero-Window Probes & Silly Window Syndrome',
          text: 'The sender guarantees unacknowledged bytes in flight never exceed the advertised window: LastByteSent − LastByteAcked ≤ rwnd. If rwnd drops to 0, the sender periodically transmits 1-byte zero-window probe segments so it discovers when buffer space reopens without deadlocking.',
        },
      ],
    },
    {
      document_id: 'doc_cn_tcp',
      file_name: 'Unit3_TCP.pdf',
      page_number: 6,
      total_pages: 8,
      course_header: 'CS302 Computer Networks · Unit 3: Transport Layer Protocols',
      section_title: '3.6 TCP Slow Start & Congestion Avoidance (AIMD)',
      quality_flag: 'ok',
      cleaned_text:
        'TCP regulates network load through a sender-side congestion window (cwnd), limiting in-flight bytes to min(cwnd, rwnd). During Slow Start, cwnd starts at 1 MSS and doubles every RTT (exponential growth) until reaching ssthresh, after which Congestion Avoidance increases cwnd linearly by 1 MSS per RTT.',
      paragraphs: [
        {
          id: 'tcp_p6_1',
          heading: '6.1 Slow Start Exponential Probing',
          text: 'TCP limits unacknowledged bytes in flight to min(cwnd, rwnd). When a connection begins, cwnd initializes to 1 MSS (or 10 MSS in RFC 6928) and increments by 1 MSS for every newly acknowledged segment—effectively doubling cwnd every Round-Trip Time (exponential growth) until cwnd reaches the slow-start threshold (ssthresh).',
        },
        {
          id: 'tcp_p6_2',
          heading: '6.2 Congestion Avoidance & Additive Increase',
          text: 'Once cwnd ≥ ssthresh, TCP enters Congestion Avoidance and grows cautiously: cwnd increases by approximately 1 MSS per RTT (specifically MSS × (MSS / cwnd) on each ACK). This linear ramp forms the Additive Increase phase of AIMD (Additive Increase, Multiplicative Decrease).',
          isCallout: true,
        },
      ],
    },
    {
      document_id: 'doc_cn_tcp',
      file_name: 'Unit3_TCP.pdf',
      page_number: 7,
      total_pages: 8,
      course_header: 'CS302 Computer Networks · Unit 3: Transport Layer Protocols',
      section_title: '3.7 Fast Retransmit & Fast Recovery (Tahoe vs Reno)',
      quality_flag: 'ok',
      cleaned_text:
        'Receiving 3 duplicate ACKs signals a single lost segment while subsequent packets still reach the receiver. TCP Reno triggers Fast Retransmit immediately without waiting for RTO expiry, sets ssthresh = cwnd / 2, and enters Fast Recovery with cwnd = ssthresh + 3 MSS, whereas TCP Tahoe resets cwnd all the way back to 1 MSS.',
      paragraphs: [
        {
          id: 'tcp_p7_1',
          heading: '7.1 Triple Duplicate ACK Detection',
          text: 'Waiting for a full Retransmission Timeout wastes multiple RTTs when only one segment is dropped. Because TCP generates an immediate duplicate ACK upon receiving an out-of-order segment, receiving 3 duplicate ACKs strongly indicates that the missing segment was lost while the network still has capacity to deliver subsequent packets.',
        },
        {
          id: 'tcp_p7_2',
          heading: '7.2 TCP Tahoe vs. TCP Reno Comparison',
          tableHeaders: ['Loss Event', 'TCP Tahoe Action', 'TCP Reno Action'],
          tableRows: [
            ['RTO Timeout', 'ssthresh = cwnd/2; cwnd = 1 MSS (Slow Start)', 'ssthresh = cwnd/2; cwnd = 1 MSS (Slow Start)'],
            ['3 Duplicate ACKs', 'ssthresh = cwnd/2; cwnd = 1 MSS (Slow Start)', 'ssthresh = cwnd/2; cwnd = ssthresh + 3 MSS (Fast Recovery)'],
          ],
          text: 'TCP Reno avoids collapsing throughput on isolated packet loss by halving cwnd instead of resetting to 1 MSS, producing the characteristic sawtooth congestion window trace.',
        },
      ],
    },
    {
      document_id: 'doc_cn_tcp',
      file_name: 'Unit3_TCP.pdf',
      page_number: 8,
      total_pages: 8,
      course_header: 'CS302 Computer Networks · Unit 3: Transport Layer Protocols',
      section_title: '3.8 Graceful Four-Way Connection Teardown & TIME_WAIT',
      quality_flag: 'ok',
      cleaned_text:
        'Because TCP is full-duplex, each direction closes independently using FIN and ACK segments (4 segments total). The active closer enters TIME_WAIT for 2 × MSL (typically 60 seconds) so delayed segments from the old connection do not corrupt a new connection reusing the same 4-tuple.',
      paragraphs: [
        {
          id: 'tcp_p8_1',
          heading: '8.1 Four-Way FIN/ACK Teardown',
          text: 'Either side may initiate teardown by sending a FIN segment (FIN_WAIT_1 -> FIN_WAIT_2 after ACK). The peer closes its own send stream with a second FIN segment (CLOSE_WAIT -> LAST_ACK), and the initiator sends the final ACK before entering TIME_WAIT.',
        },
        {
          id: 'tcp_p8_2',
          heading: '8.2 Purpose of the 2·MSL TIME_WAIT State',
          text: 'Holding TIME_WAIT for twice the Maximum Segment Lifetime (2 × MSL) accomplishes two guarantees: (1) if the final ACK is lost, the active closer can still retransmit it upon receiving a retransmitted FIN; and (2) stray old packets expire in the network before the same IP/port 4-tuple is reused.',
        },
      ],
    },
  ],

  doc_cn_congestion: [
    {
      document_id: 'doc_cn_congestion',
      file_name: 'Lecture06_CongestionControl.pdf',
      page_number: 1,
      total_pages: 6,
      course_header: 'CS302 Computer Networks · Lecture 06: Congestion Control & Queue Management',
      section_title: '6.1 Flow Control vs. Congestion Control',
      quality_flag: 'ok',
      cleaned_text:
        'Flow control is an end-to-end mechanism protecting a single receiver buffer via rwnd, whereas congestion control is a network-wide mechanism protecting intermediate router queues via cwnd.',
      paragraphs: [
        {
          id: 'cc_p1_1',
          heading: 'Distinguishing Flow Control and Congestion Control',
          text: 'Students frequently conflate flow control and congestion control on exams. Flow control protects the receiver’s memory buffer using the advertised window (rwnd) carried explicitly in TCP headers. Congestion control protects shared intermediate routers from bufferbloat and congestion collapse using the sender-inferred congestion window (cwnd).',
        },
        {
          id: 'cc_p1_2',
          heading: 'Causes & Costs of Congestion',
          text: 'As offered load approaches bottleneck link capacity, router queuing delay increases asymptotically toward infinity. Beyond capacity, tail-drop queues discard packets, causing sender retransmissions that consume bandwidth without increasing goodput.',
          isCallout: true,
        },
      ],
    },
    {
      document_id: 'doc_cn_congestion',
      file_name: 'Lecture06_CongestionControl.pdf',
      page_number: 2,
      total_pages: 6,
      course_header: 'CS302 Computer Networks · Lecture 06: Congestion Control & Queue Management',
      section_title: '6.2 AIMD Fairness & Convergence Proof',
      quality_flag: 'ok',
      cleaned_text:
        'Additive Increase Multiplicative Decrease (AIMD) guarantees that two competing TCP flows sharing a single bottleneck link with equal RTT converge to equal throughput shares along the 45-degree fairness line.',
      paragraphs: [
        {
          id: 'cc_p2_1',
          heading: 'Chiu-Jain Phase Plot & Efficiency',
          text: 'In the Chiu-Jain vector diagram for two competing flows (x1, x2) sharing bottleneck bandwidth R, Additive Increase shifts the operating point along a 45-degree slope (+1, +1) while Multiplicative Decrease halves both coordinates toward the origin (0.5·x1, 0.5·x2). Repeated cycles strictly reduce the ratio imbalance until both flows share R/2 equally.',
        },
      ],
    },
    {
      document_id: 'doc_cn_congestion',
      file_name: 'Lecture06_CongestionControl.pdf',
      page_number: 3,
      total_pages: 6,
      course_header: 'CS302 Computer Networks · Lecture 06: Congestion Control & Queue Management',
      section_title: '6.3 Explicit Congestion Notification (ECN) & RED',
      quality_flag: 'ok',
      cleaned_text:
        'Random Early Detection (RED) monitors average router queue occupancy and probabilistically marks packets with ECN bits (ECE/CWR flags in TCP) before the buffer completely overflows, eliminating global TCP synchronization.',
      paragraphs: [
        {
          id: 'cc_p3_1',
          heading: 'Active Queue Management (RED + ECN)',
          text: 'Rather than waiting for tail-drop overflows that trigger simultaneous timeouts across all flows, RED tracks an exponentially weighted average queue length. When occupancy falls between min_th and max_th, routers mark IP ECN bits; the TCP receiver echoes the ECE flag back so the sender halves cwnd cleanly without losing packets.',
        },
      ],
    },
    {
      document_id: 'doc_cn_congestion',
      file_name: 'Lecture06_CongestionControl.pdf',
      page_number: 4,
      total_pages: 6,
      course_header: 'CS302 Computer Networks · Lecture 06: Congestion Control & Queue Management',
      section_title: '6.4 TCP CUBIC & High Bandwidth-Delay Products',
      quality_flag: 'ok',
      cleaned_text:
        'Standard Reno AIMD recovers slowly on high-speed long-distance links. Linux defaults to TCP CUBIC, where cwnd grows as a cubic function of elapsed time since the last loss event, independent of RTT.',
      paragraphs: [
        {
          id: 'cc_p4_1',
          heading: 'Why High-BDP Networks Use CUBIC',
          text: 'On a 10 Gbps link with 100 ms RTT, Reno requires thousands of RTTs to recover full utilization after halving cwnd. TCP CUBIC remembers W_max before loss, rapidly climbs toward W_max with a concave curve, plateaus around W_max to probe stability, and then expands convexly to discover newly available bandwidth.',
        },
      ],
    },
    {
      document_id: 'doc_cn_congestion',
      file_name: 'Lecture06_CongestionControl.pdf',
      page_number: 5,
      total_pages: 6,
      course_header: 'CS302 Computer Networks · Lecture 06: Congestion Control & Queue Management',
      section_title: '6.5 Worked Numerical: Sawtooth Throughput Formula',
      quality_flag: 'ok',
      cleaned_text:
        'Average TCP Reno throughput is approximated by 0.75 * W_max * MSS / RTT, or in terms of loss probability L as 1.22 * MSS / (RTT * sqrt(L)).',
      paragraphs: [
        {
          id: 'cc_p5_1',
          heading: 'Steady-State Throughput Equation',
          text: 'When cwnd oscillates periodically between W/2 and W in Congestion Avoidance, average throughput equals 0.75 × (W × MSS) / RTT. Expressing throughput as a function of segment loss rate L gives the classic Mathis formula: Throughput ≈ (1.22 × MSS) / (RTT × √L).',
          isCallout: true,
        },
      ],
    },
    {
      document_id: 'doc_cn_congestion',
      file_name: 'Lecture06_CongestionControl.pdf',
      page_number: 6,
      total_pages: 6,
      course_header: 'CS302 Computer Networks · Lecture 06: Congestion Control & Queue Management',
      section_title: '6.6 Exam Checklist & Practice Problems',
      quality_flag: 'ok',
      cleaned_text:
        'Practice Problem 1: Given MSS = 1 KB, initial ssthresh = 16 KB, trace cwnd across 10 RTTs if a triple duplicate ACK occurs at RTT 6 and a timeout occurs at RTT 9.',
      paragraphs: [
        {
          id: 'cc_p6_1',
          heading: 'Worked Exam Trace Summary',
          text: 'At RTT 1..5 cwnd grows 1 -> 2 -> 4 -> 8 -> 16 KB (Slow Start ends at ssthresh = 16). At RTT 6 cwnd reaches 17 KB and hits 3 duplicate ACKs: TCP Reno sets ssthresh = 8 KB and cwnd = 8 KB (Fast Recovery), growing linearly to 9 KB, 10 KB until the timeout at RTT 9 resets cwnd to 1 KB and ssthresh to 5 KB.',
        },
      ],
    },
  ],

  doc_cn_datalink: [
    {
      document_id: 'doc_cn_datalink',
      file_name: 'Unit2_DataLink_Framing.pdf',
      page_number: 1,
      total_pages: 5,
      course_header: 'CS302 Computer Networks · Unit 2: Data Link Layer',
      section_title: '2.1 Framing, Bit Stuffing & CRC Error Detection',
      quality_flag: 'ok',
      cleaned_text:
        'HDLC framing uses the 01111110 flag byte and inserts a stuffed 0 bit after any five consecutive 1s in the payload. Cyclic Redundancy Check (CRC) treats frame bits as polynomials over GF(2) and appends an r-bit remainder.',
      paragraphs: [
        {
          id: 'dl_p1_1',
          heading: 'Framing & Bit Stuffing',
          text: 'To prevent payload bit patterns from mimicking the 01111110 frame delimiter, HDLC transmitters automatically stuff a 0 bit whenever five consecutive 1 bits appear in payload data. The receiver removes any 0 immediately following five 1s.',
        },
        {
          id: 'dl_p1_2',
          heading: 'CRC-32 Polynomial Division',
          text: 'Ethernet frames append a 32-bit Frame Check Sequence computed via modulo-2 polynomial division (XOR without carries). CRC detects all single-bit errors, double-bit errors, odd numbers of errors, and burst errors up to length r.',
        },
      ],
    },
    {
      document_id: 'doc_cn_datalink',
      file_name: 'Unit2_DataLink_Framing.pdf',
      page_number: 2,
      total_pages: 5,
      course_header: 'CS302 Computer Networks · Unit 2: Data Link Layer',
      section_title: '2.2 ARQ Protocols: Go-Back-N vs. Selective Repeat',
      quality_flag: 'ok',
      cleaned_text:
        'Go-Back-N uses cumulative acknowledgements and retransmits all frames from the lost frame onward, with max sender window 2^k - 1. Selective Repeat buffers out-of-order frames individually and restricts window size to 2^(k-1).',
      paragraphs: [
        {
          id: 'dl_p2_1',
          heading: 'Window Size Constraints',
          text: 'With k-bit sequence numbers, Go-Back-N supports a maximum sender window of 2^k − 1 (receiver window = 1). Selective Repeat requires both sender and receiver windows to be at most 2^(k−1) so new frames cannot be confused with retransmissions of old sequence numbers.',
        },
      ],
    },
  ],

  doc_cn_lab: [
    {
      document_id: 'doc_cn_lab',
      file_name: 'LabManual_Wireshark.pdf',
      page_number: 1,
      total_pages: 4,
      course_header: 'CS302 Lab Manual · Experiment 4: Capturing TCP Flows in Wireshark',
      section_title: '4.1 Inspecting Three-Way Handshake & Relative Sequence Numbers',
      quality_flag: 'ok',
      cleaned_text:
        'Apply the Wireshark display filter tcp.flags.syn == 1 to isolate connection setup packets. Wireshark displays Relative Sequence Numbers starting at 0 by default; inspect the Raw Sequence Number in the packet bytes pane to observe the true 32-bit ISN.',
      paragraphs: [
        {
          id: 'lab_p1_1',
          heading: 'Wireshark Display Filters',
          text: 'Filter captured traffic using tcp.flags.syn == 1 or tcp.stream eq 0 to isolate a single HTTP/TCP session. Observe that the SYN and SYN-ACK frames consume 1 phantom sequence number even though TCP Payload Length = 0 bytes.',
        },
      ],
    },
  ],

  doc_cn_pyq: [
    {
      document_id: 'doc_cn_pyq',
      file_name: 'Midterm_QuestionBank.pdf',
      page_number: 1,
      total_pages: 4,
      course_header: 'CS302 Question Bank · Previous Midterm Examinations (2023–2025)',
      section_title: 'Section A — Short Conceptual Questions (2 Marks Each)',
      quality_flag: 'sparse',
      cleaned_text:
        'Q1. Differentiate between TCP Flow Control (rwnd) and Congestion Control (cwnd). Q2. Why does TCP require a 2*MSL TIME_WAIT state? Q3. Compare TCP Tahoe and TCP Reno upon receiving 3 duplicate ACKs.',
      paragraphs: [
        {
          id: 'pyq_p1_1',
          heading: 'High-Frequency Exam Questions',
          text: 'Q1. Differentiate between TCP Flow Control (rwnd) and Congestion Control (cwnd) with equations. Q2. Explain why TCP uses a three-way handshake instead of a two-way handshake to prevent stale duplicate connections. Q3. Contrast TCP Tahoe and TCP Reno reactions to triple duplicate ACKs.',
        },
      ],
    },
  ],

  // DBMS (CS304)
  doc_db_norm: [
    {
      document_id: 'doc_db_norm',
      file_name: 'Unit2_Normalization_BCNF.pdf',
      page_number: 1,
      total_pages: 5,
      course_header: 'CS304 Database Management Systems · Unit 2: Relational Schema Design',
      section_title: '2.1 Functional Dependencies, 3NF & Boyce-Codd Normal Form (BCNF)',
      quality_flag: 'ok',
      cleaned_text:
        'A relation R is in Boyce-Codd Normal Form (BCNF) if for every non-trivial functional dependency X -> Y holding on R, X is a superkey of R. Unlike 3NF, BCNF guarantees elimination of all FD-driven redundancy, though dependency preservation is not always achievable.',
      paragraphs: [
        {
          id: 'db_p1_1',
          heading: 'Definition of BCNF vs. 3NF',
          text: 'A relation schema R is in Boyce-Codd Normal Form (BCNF) if and only if for every non-trivial functional dependency X → Y that holds in R, the determinant X is a superkey of R. Third Normal Form (3NF) relaxes this slightly by also allowing Y to be a prime attribute (part of some candidate key).',
        },
        {
          id: 'db_p1_2',
          heading: 'Lossless-Join vs. Dependency Preservation',
          text: 'Every relational schema admits a lossless-join decomposition into BCNF, and a lossless-join, dependency-preserving decomposition into 3NF. However, some schemas cannot achieve both BCNF and dependency preservation simultaneously—a classic trade-off tested in CS304 exams.',
          isCallout: true,
        },
      ],
    },
    {
      document_id: 'doc_db_norm',
      file_name: 'Unit2_Normalization_BCNF.pdf',
      page_number: 2,
      total_pages: 5,
      course_header: 'CS304 Database Management Systems · Unit 2: Relational Schema Design',
      section_title: '2.2 Armstrong’s Axioms & Canonical Cover',
      quality_flag: 'ok',
      cleaned_text:
        'Armstrong’s Axioms (Reflexivity, Augmentation, Transitivity) are sound and complete for computing attribute closures X+ and minimal canonical covers Fc.',
      paragraphs: [
        {
          id: 'db_p2_1',
          heading: 'Attribute Closure Algorithm',
          text: 'To test whether X is a superkey, compute X+ iteratively: start with result = X, and repeatedly add B whenever an FD A → B exists with A ⊆ result. If X+ contains all attributes of R, X is a superkey.',
        },
      ],
    },
  ],

  doc_db_bplus: [
    {
      document_id: 'doc_db_bplus',
      file_name: 'Lecture09_BPlus_Trees.pdf',
      page_number: 1,
      total_pages: 4,
      course_header: 'CS304 Database Management Systems · Lecture 09: Storage & Indexing',
      section_title: '9.1 B+ Tree Structure & Range Query Efficiency',
      quality_flag: 'ok',
      cleaned_text:
        'In a B+ Tree of order p, all data pointers reside strictly in leaf nodes, which are linked together as a doubly-linked list for sequential range scans. Internal nodes store only routing keys and child pointers, maximizing fan-out and minimizing disk I/O height.',
      paragraphs: [
        {
          id: 'bp_p1_1',
          heading: 'Why Databases Prefer B+ Trees Over B-Trees',
          text: 'In a B+ Tree, record pointers appear only in leaf nodes while internal nodes hold purely search keys and child block pointers. This maximizes internal node fan-out (often 100–500 children per 8 KB page), keeping tree height to 3–4 disk reads even for tens of millions of rows. Linked leaf nodes make range queries (BETWEEN, ORDER BY) linear sequential scans.',
        },
      ],
    },
  ],

  doc_db_acid: [
    {
      document_id: 'doc_db_acid',
      file_name: 'SQL_Transactions_ACID.pdf',
      page_number: 1,
      total_pages: 4,
      course_header: 'CS304 Database Management Systems · Unit 4: Transaction Management',
      section_title: '4.1 ACID Properties & Two-Phase Locking (2PL)',
      quality_flag: 'ok',
      cleaned_text:
        'ACID stands for Atomicity, Consistency, Isolation, and Durability. Strict Two-Phase Locking (Strict 2PL) holds all exclusive (X) locks until commit or abort, guaranteeing conflict serializability and avoiding cascading rollbacks.',
      paragraphs: [
        {
          id: 'ac_p1_1',
          heading: 'Strict 2PL & Write-Ahead Logging (WAL)',
          text: 'Strict 2PL requires transactions to acquire all needed locks in the growing phase and hold every exclusive write lock until commit/abort, preventing dirty reads and cascading aborts. Durability and Atomicity rely on Write-Ahead Logging (WAL), ensuring undo/redo log records flush to stable storage before dirty data pages.',
        },
      ],
    },
  ],

  // Operating Systems (CS306)
  doc_os_deadlock: [
    {
      document_id: 'doc_os_deadlock',
      file_name: 'Unit4_Deadlocks_Bankers.pdf',
      page_number: 1,
      total_pages: 4,
      course_header: 'CS306 Operating Systems · Unit 4: Deadlocks',
      section_title: '4.1 Coffman Conditions & Banker’s Safety Algorithm',
      quality_flag: 'ok',
      cleaned_text:
        'Deadlock arises only when all four Coffman conditions hold simultaneously: Mutual Exclusion, Hold and Wait, No Preemption, and Circular Wait. Banker’s Algorithm avoids deadlock by granting resource requests only when the resulting allocation state remains safe.',
      paragraphs: [
        {
          id: 'os_p1_1',
          heading: 'Four Necessary Conditions for Deadlock',
          text: 'A system can enter deadlock if and only if four conditions hold simultaneously: (1) Mutual Exclusion, (2) Hold and Wait, (3) No Preemption, and (4) Circular Wait. Banker’s Algorithm verifies a safe execution sequence exists where every process’s Need[i] ≤ Work before approving any allocation.',
        },
      ],
    },
  ],

  doc_os_paging: [
    {
      document_id: 'doc_os_paging',
      file_name: 'Virtual_Memory_Paging.pdf',
      page_number: 1,
      total_pages: 4,
      course_header: 'CS306 Operating Systems · Unit 5: Virtual Memory',
      section_title: '5.1 Demand Paging, TLB Hit Ratio & Effective Access Time',
      quality_flag: 'ok',
      cleaned_text:
        'Effective Access Time (EAT) with a Translation Lookaside Buffer (TLB) hit ratio alpha is alpha * (TLB + mem) + (1 - alpha) * (TLB + 2 * mem). Thrashing occurs when working sets exceed physical frames.',
      paragraphs: [
        {
          id: 'os_pg_1',
          heading: 'TLB Effective Access Time (EAT)',
          text: 'A Translation Lookaside Buffer caches recent virtual-to-physical page translations in fast associative hardware. With hit ratio α, TLB lookup time ε, and memory access time m, EAT = α(ε + m) + (1 − α)(ε + 2m).',
        },
      ],
    },
  ],

  doc_os_sched: [
    {
      document_id: 'doc_os_sched',
      file_name: 'CPU_Scheduling_Algos.pdf',
      page_number: 1,
      total_pages: 4,
      course_header: 'CS306 Operating Systems · Unit 3: Process Scheduling',
      section_title: '3.1 Preemptive SRTF, Round Robin & Convoy Effect',
      quality_flag: 'ok',
      cleaned_text:
        'Shortest Remaining Time First (SRTF) yields provably minimum average waiting time among scheduling policies, whereas FCFS suffers from the convoy effect behind CPU-bound jobs.',
      paragraphs: [
        {
          id: 'os_sc_1',
          heading: 'Comparing FCFS, SJF/SRTF & Round Robin',
          text: 'First-Come First-Served (FCFS) is non-preemptive and suffers from the convoy effect when short I/O-bound processes wait behind one long CPU-bound process. Round Robin improves interactive response time by assigning a fixed time quantum q, trading context-switch overhead for fairness.',
        },
      ],
    },
  ],
};

export const INITIAL_CONVERSATIONS: Conversation[] = [
  // Computer Networks
  {
    id: 'conv_cn_1',
    workspace_id: 'ws_cn_cs302',
    title: 'Midterm Prep: TCP Handshake & AIMD',
    created_at: hoursAgo(2),
    updated_at: minsAgo(4),
  },
  {
    id: 'conv_cn_2',
    workspace_id: 'ws_cn_cs302',
    title: 'Tahoe vs Reno Duplicate ACKs',
    created_at: hoursAgo(4),
    updated_at: hoursAgo(3),
  },
  {
    id: 'conv_cn_3',
    workspace_id: 'ws_cn_cs302',
    title: 'Wireshark Lab 4 Display Filters',
    created_at: daysAgo(1),
    updated_at: daysAgo(1),
  },
  {
    id: 'conv_cn_4',
    workspace_id: 'ws_cn_cs302',
    title: 'HDLC Bit Stuffing & CRC-32',
    created_at: daysAgo(1),
    updated_at: daysAgo(1),
  },

  // DBMS
  {
    id: 'conv_db_1',
    workspace_id: 'ws_dbms_cs304',
    title: 'BCNF vs 3NF Trade-offs',
    created_at: hoursAgo(6),
    updated_at: hoursAgo(5),
  },
  {
    id: 'conv_db_2',
    workspace_id: 'ws_dbms_cs304',
    title: 'B+ Tree Leaf Linking & Fan-Out',
    created_at: daysAgo(1),
    updated_at: daysAgo(1),
  },

  // OS
  {
    id: 'conv_os_1',
    workspace_id: 'ws_os_cs306',
    title: 'Banker’s Algorithm Safety Check',
    created_at: daysAgo(1),
    updated_at: daysAgo(1),
  },
];

export const INITIAL_MESSAGES: Record<string, Message[]> = {
  conv_cn_1: [
    {
      id: 'msg_cn_1',
      conversation_id: 'conv_cn_1',
      role: 'assistant',
      input_mode: 'text',
      content:
        'Based on your Computer Networks workspace notes, TCP establishes a full-duplex connection via a three-way handshake (SYN with randomized ISN x, server SYN-ACK with seq y and ack x+1, and client ACK moving both sides to ESTABLISHED) [1].\n\nOnce connected, TCP regulates transmission using two windows simultaneously: flow control protects the receiver socket buffer via rwnd, while congestion control limits network load via cwnd—starting in Slow Start (doubling each RTT until ssthresh) and transitioning to linear Congestion Avoidance (AIMD) [2] [3].',
      citations: [
        {
          index: 1,
          document_id: 'doc_cn_tcp',
          file_name: 'Unit3_TCP.pdf',
          page_number: 4,
          chunk_id: 'doc_cn_tcp_p4_c0',
          paragraph_id: 'tcp_p4_1',
          excerpt:
            'TCP establishes a reliable full-duplex connection using a three-way handshake (SYN, SYN-ACK, ACK) to synchronize sequence numbers and negotiate MSS parameters before transferring application data.',
          score: 0.94,
        },
        {
          index: 2,
          document_id: 'doc_cn_tcp',
          file_name: 'Unit3_TCP.pdf',
          page_number: 6,
          chunk_id: 'doc_cn_tcp_p6_c0',
          paragraph_id: 'tcp_p6_1',
          excerpt:
            'TCP limits unacknowledged bytes in flight to min(cwnd, rwnd). When a connection begins, cwnd initializes to 1 MSS and doubles every Round-Trip Time until cwnd reaches ssthresh.',
          score: 0.91,
        },
        {
          index: 3,
          document_id: 'doc_cn_congestion',
          file_name: 'Lecture06_CongestionControl.pdf',
          page_number: 1,
          chunk_id: 'doc_cn_congestion_p1_c0',
          paragraph_id: 'cc_p1_1',
          excerpt:
            'Flow control protects the receiver’s memory buffer using the advertised window (rwnd). Congestion control protects shared intermediate routers using the sender-inferred congestion window (cwnd).',
          score: 0.88,
        },
      ],
      insufficient_evidence: false,
      helpful: null,
      audio_overview: {
        artifact_id: 'aud_cn_1',
        message_id: 'msg_cn_1',
        script_text:
          'Here is a concise revision overview from your Computer Networks notes. TCP starts every session with a three-way handshake: SYN, SYN-ACK, and ACK, synchronizing randomized initial sequence numbers. During transfer, TCP balances two limits: the receiver advertised window protects host memory, while the congestion window protects router queues—growing exponentially in Slow Start until ssthresh, then linearly under AIMD Congestion Avoidance.',
        duration_estimate_sec: 46,
        source_count: 2,
        cached: true,
        created_at: minsAgo(6),
      },
      created_at: minsAgo(8),
    },
    {
      id: 'msg_cn_2',
      conversation_id: 'conv_cn_1',
      role: 'user',
      input_mode: 'text',
      content: 'How does TCP Reno differ from TCP Tahoe when 3 duplicate ACKs arrive?',
      citations: [],
      insufficient_evidence: false,
      created_at: minsAgo(5),
    },
    {
      id: 'msg_cn_3',
      conversation_id: 'conv_cn_1',
      role: 'assistant',
      input_mode: 'text',
      content:
        'When 3 duplicate ACKs arrive (indicating a single lost segment while later segments still get through), both variants set ssthresh = cwnd / 2, but their recovery paths diverge [1]:\n\n• TCP Tahoe always collapses cwnd back to 1 MSS and re-enters Slow Start—the same reaction as a full RTO timeout [1].\n• TCP Reno performs Fast Retransmit and enters Fast Recovery, setting cwnd = ssthresh + 3 MSS instead of dropping to 1 MSS, preserving throughput in the classic AIMD sawtooth pattern [1] [2].',
      citations: [
        {
          index: 1,
          document_id: 'doc_cn_tcp',
          file_name: 'Unit3_TCP.pdf',
          page_number: 7,
          chunk_id: 'doc_cn_tcp_p7_c1',
          paragraph_id: 'tcp_p7_2',
          excerpt:
            'TCP Reno triggers Fast Retransmit immediately, sets ssthresh = cwnd / 2, and enters Fast Recovery with cwnd = ssthresh + 3 MSS, whereas TCP Tahoe resets cwnd all the way back to 1 MSS.',
          score: 0.96,
        },
        {
          index: 2,
          document_id: 'doc_cn_congestion',
          file_name: 'Lecture06_CongestionControl.pdf',
          page_number: 6,
          chunk_id: 'doc_cn_congestion_p6_c0',
          paragraph_id: 'cc_p6_1',
          excerpt:
            'At RTT 6 cwnd reaches 17 KB and hits 3 duplicate ACKs: TCP Reno sets ssthresh = 8 KB and cwnd = 8 KB (Fast Recovery), growing linearly until timeout.',
          score: 0.87,
        },
      ],
      insufficient_evidence: false,
      helpful: 'up',
      audio_overview: null,
      created_at: minsAgo(4),
    },
  ],

  conv_cn_2: [
    {
      id: 'msg_cn_201',
      conversation_id: 'conv_cn_2',
      role: 'user',
      input_mode: 'text',
      content: 'What is the steady-state TCP Reno throughput formula?',
      citations: [],
      insufficient_evidence: false,
      created_at: hoursAgo(3),
    },
    {
      id: 'msg_cn_202',
      conversation_id: 'conv_cn_2',
      role: 'assistant',
      input_mode: 'text',
      content:
        'In steady-state Congestion Avoidance oscillating between W/2 and W, average TCP Reno throughput is 0.75 × (W × MSS) / RTT, or in terms of loss probability L via the Mathis equation: Throughput ≈ (1.22 × MSS) / (RTT × √L) [1].',
      citations: [
        {
          index: 1,
          document_id: 'doc_cn_congestion',
          file_name: 'Lecture06_CongestionControl.pdf',
          page_number: 5,
          chunk_id: 'doc_cn_congestion_p5_c0',
          paragraph_id: 'cc_p5_1',
          excerpt:
            'Average throughput equals 0.75 × (W × MSS) / RTT. Expressing throughput as a function of segment loss rate L gives the classic Mathis formula: Throughput ≈ (1.22 × MSS) / (RTT × √L).',
          score: 0.95,
        },
      ],
      insufficient_evidence: false,
      created_at: hoursAgo(3),
    },
  ],

  conv_cn_3: [
    {
      id: 'msg_cn_301',
      conversation_id: 'conv_cn_3',
      role: 'user',
      input_mode: 'text',
      content: 'Which Wireshark display filter isolates TCP connection setup packets?',
      citations: [],
      insufficient_evidence: false,
      created_at: daysAgo(1),
    },
    {
      id: 'msg_cn_302',
      conversation_id: 'conv_cn_3',
      role: 'assistant',
      input_mode: 'text',
      content:
        'Use the display filter tcp.flags.syn == 1 to isolate SYN and SYN-ACK setup frames, or tcp.stream eq 0 to follow a single TCP session [1]. Remember Wireshark displays relative sequence numbers starting at 0 unless you inspect raw bytes [1].',
      citations: [
        {
          index: 1,
          document_id: 'doc_cn_lab',
          file_name: 'LabManual_Wireshark.pdf',
          page_number: 1,
          chunk_id: 'doc_cn_lab_p1_c0',
          paragraph_id: 'lab_p1_1',
          excerpt:
            'Filter captured traffic using tcp.flags.syn == 1 or tcp.stream eq 0 to isolate a single HTTP/TCP session.',
          score: 0.93,
        },
      ],
      insufficient_evidence: false,
      created_at: daysAgo(1),
    },
  ],

  conv_cn_4: [
    {
      id: 'msg_cn_401',
      conversation_id: 'conv_cn_4',
      role: 'user',
      input_mode: 'text',
      content: 'How does HDLC bit stuffing prevent false frame delimiters?',
      citations: [],
      insufficient_evidence: false,
      created_at: daysAgo(1),
    },
    {
      id: 'msg_cn_402',
      conversation_id: 'conv_cn_4',
      role: 'assistant',
      input_mode: 'text',
      content:
        'HDLC frames are delimited by the bit pattern 01111110. Whenever five consecutive 1s occur in the payload, the transmitter automatically inserts a 0 bit, and the receiver strips any 0 immediately following five 1s [1].',
      citations: [
        {
          index: 1,
          document_id: 'doc_cn_datalink',
          file_name: 'Unit2_DataLink_Framing.pdf',
          page_number: 1,
          chunk_id: 'doc_cn_datalink_p1_c0',
          paragraph_id: 'dl_p1_1',
          excerpt:
            'To prevent payload bit patterns from mimicking the 01111110 frame delimiter, HDLC transmitters automatically stuff a 0 bit whenever five consecutive 1 bits appear in payload data.',
          score: 0.94,
        },
      ],
      insufficient_evidence: false,
      created_at: daysAgo(1),
    },
  ],

  // DBMS
  conv_db_1: [
    {
      id: 'msg_db_101',
      conversation_id: 'conv_db_1',
      role: 'user',
      input_mode: 'text',
      content: 'What is the core difference between BCNF and 3NF?',
      citations: [],
      insufficient_evidence: false,
      created_at: hoursAgo(5),
    },
    {
      id: 'msg_db_102',
      conversation_id: 'conv_db_1',
      role: 'assistant',
      input_mode: 'text',
      content:
        'In Boyce-Codd Normal Form (BCNF), every non-trivial functional dependency X → Y requires X to be a superkey of R [1]. Third Normal Form (3NF) relaxes this by permitting Y to be a prime attribute; consequently 3NF always guarantees lossless-join and dependency-preserving decompositions, whereas BCNF may sacrifice dependency preservation [1].',
      citations: [
        {
          index: 1,
          document_id: 'doc_db_norm',
          file_name: 'Unit2_Normalization_BCNF.pdf',
          page_number: 1,
          chunk_id: 'doc_db_norm_p1_c0',
          paragraph_id: 'db_p1_1',
          excerpt:
            'A relation schema R is in Boyce-Codd Normal Form (BCNF) if and only if for every non-trivial functional dependency X → Y that holds in R, the determinant X is a superkey of R.',
          score: 0.95,
        },
      ],
      insufficient_evidence: false,
      created_at: hoursAgo(5),
    },
  ],

  conv_db_2: [
    {
      id: 'msg_db_201',
      conversation_id: 'conv_db_2',
      role: 'user',
      input_mode: 'text',
      content: 'Why do relational databases favor B+ Trees over standard B-Trees?',
      citations: [],
      insufficient_evidence: false,
      created_at: daysAgo(1),
    },
    {
      id: 'msg_db_202',
      conversation_id: 'conv_db_2',
      role: 'assistant',
      input_mode: 'text',
      content:
        'B+ Trees store record pointers exclusively in leaf nodes, freeing internal nodes to hold more routing keys and maximizing fan-out (keeping tree height around 3–4 disk reads) [1]. Additionally, all leaf nodes are linked sequentially, making range queries fast linear scans [1].',
      citations: [
        {
          index: 1,
          document_id: 'doc_db_bplus',
          file_name: 'Lecture09_BPlus_Trees.pdf',
          page_number: 1,
          chunk_id: 'doc_db_bplus_p1_c0',
          paragraph_id: 'bp_p1_1',
          excerpt:
            'In a B+ Tree, record pointers appear only in leaf nodes while internal nodes hold purely search keys and child block pointers. Linked leaf nodes make range queries linear sequential scans.',
          score: 0.94,
        },
      ],
      insufficient_evidence: false,
      created_at: daysAgo(1),
    },
  ],

  // OS
  conv_os_1: [
    {
      id: 'msg_os_101',
      conversation_id: 'conv_os_1',
      role: 'user',
      input_mode: 'text',
      content: 'List the four Coffman conditions required for deadlock.',
      citations: [],
      insufficient_evidence: false,
      created_at: daysAgo(1),
    },
    {
      id: 'msg_os_102',
      conversation_id: 'conv_os_1',
      role: 'assistant',
      input_mode: 'text',
      content:
        'Deadlock can arise only when all four Coffman conditions hold simultaneously: (1) Mutual Exclusion, (2) Hold and Wait, (3) No Preemption, and (4) Circular Wait [1]. Banker’s Algorithm prevents deadlock by checking for a safe execution sequence (Need[i] ≤ Work) before granting requests [1].',
      citations: [
        {
          index: 1,
          document_id: 'doc_os_deadlock',
          file_name: 'Unit4_Deadlocks_Bankers.pdf',
          page_number: 1,
          chunk_id: 'doc_os_deadlock_p1_c0',
          paragraph_id: 'os_p1_1',
          excerpt:
            'A system can enter deadlock if and only if four conditions hold simultaneously: Mutual Exclusion, Hold and Wait, No Preemption, and Circular Wait.',
          score: 0.95,
        },
      ],
      insufficient_evidence: false,
      created_at: daysAgo(1),
    },
  ],
};

export const INITIAL_MEDIA_ARTIFACTS: MediaArtifact[] = [
  {
    id: 'vid_cn_tcp_01',
    workspace_id: 'ws_cn_cs302',
    message_id: 'msg_cn_1',
    artifact_type: 'explainer_video',
    topic: 'TCP Three-Way Handshake & Congestion Control (AIMD)',
    status: 'ready',
    pipeline_step: 'done',
    duration_seconds: 78,
    citations: [
      {
        index: 1,
        document_id: 'doc_cn_tcp',
        file_name: 'Unit3_TCP.pdf',
        page_number: 4,
        chunk_id: 'doc_cn_tcp_p4_c0',
        excerpt: 'Three-way handshake synchronizes ISN via SYN, SYN-ACK, ACK.',
        score: 0.94,
      },
      {
        index: 2,
        document_id: 'doc_cn_tcp',
        file_name: 'Unit3_TCP.pdf',
        page_number: 6,
        chunk_id: 'doc_cn_tcp_p6_c0',
        excerpt: 'Slow Start doubles cwnd per RTT until ssthresh, then linear AIMD.',
        score: 0.91,
      },
      {
        index: 3,
        document_id: 'doc_cn_congestion',
        file_name: 'Lecture06_CongestionControl.pdf',
        page_number: 1,
        chunk_id: 'doc_cn_congestion_p1_c0',
        excerpt: 'Flow control protects receiver buffer (rwnd); congestion control protects routers (cwnd).',
        score: 0.88,
      },
    ],
    storyboard: [
      {
        slide_number: 1,
        title: 'TCP Connection Setup: Three-Way Handshake',
        subtitle: 'CS302 Computer Networks · Unit 3',
        bullets: [
          'Step 1: Client sends SYN with randomized Initial Sequence Number (ISN = x)',
          'Step 2: Server allocates buffers & replies SYN-ACK (seq = y, ack = x + 1)',
          'Step 3: Client sends ACK (ack = y + 1) -> Both reach ESTABLISHED',
        ],
        caption: 'SYN, SYN-ACK, and ACK synchronize sequence numbers before byte streaming begins.',
        narration_script:
          'Every reliable TCP session opens with the three-way handshake. First, the client sends a SYN packet carrying a random initial sequence number x. The server replies with SYN-ACK acknowledging x plus one, and the client confirms with a final ACK so both endpoints enter the ESTABLISHED state.',
        duration_sec: 19,
        cited_sources: [{ file_name: 'Unit3_TCP.pdf', page_number: 4 }],
      },
      {
        slide_number: 2,
        title: 'Flow Control (rwnd) vs. Congestion Control (cwnd)',
        subtitle: 'Protecting Receiver Buffers & Router Queues',
        bullets: [
          'In-flight limit: LastByteSent − LastByteAcked ≤ min(cwnd, rwnd)',
          'rwnd: Receiver-advertised buffer space inside every TCP header',
          'cwnd: Sender-inferred network capacity limit preventing router overflow',
        ],
        caption: 'Effective sending rate is bounded by the stricter of receiver rwnd and network cwnd.',
        narration_script:
          'Once connected, TCP respects two ceilings at once. The receiver advertises its free buffer space using rwnd for flow control, while the sender infers network capacity using cwnd to avoid congesting intermediate routers.',
        duration_sec: 20,
        cited_sources: [
          { file_name: 'Unit3_TCP.pdf', page_number: 5 },
          { file_name: 'Lecture06_CongestionControl.pdf', page_number: 1 },
        ],
      },
      {
        slide_number: 3,
        title: 'Slow Start & AIMD Sawtooth Recovery',
        subtitle: 'Exponential Probing -> Linear Avoidance',
        bullets: [
          'Slow Start: cwnd doubles every RTT until reaching ssthresh',
          'Congestion Avoidance: Additive Increase (+1 MSS per RTT)',
          'TCP Reno on 3 Dup ACKs: Halves cwnd (Fast Recovery) instead of resetting to 1 MSS',
        ],
        caption: 'TCP Reno Fast Recovery halves cwnd on triple duplicate ACKs, sustaining higher throughput.',
        narration_script:
          'During Slow Start, cwnd doubles every round-trip time until it hits ssthresh, then switches to linear additive increase. When three duplicate acknowledgements arrive, TCP Reno triggers Fast Retransmit and halves cwnd rather than collapsing back to one MSS like TCP Tahoe.',
        duration_sec: 23,
        cited_sources: [
          { file_name: 'Unit3_TCP.pdf', page_number: 6 },
          { file_name: 'Unit3_TCP.pdf', page_number: 7 },
        ],
      },
      {
        slide_number: 4,
        title: 'Source Attribution & Verification',
        subtitle: 'Strictly Grounded in CS302 Workspace PDFs',
        bullets: [
          'Unit3_TCP.pdf — Pages 4, 5, 6, and 7 (Handshake, rwnd, Slow Start, Fast Recovery)',
          'Lecture06_CongestionControl.pdf — Page 1 (Flow vs. Congestion Control)',
          'Zero external or unverified parametric sources used in this explainer',
        ],
        caption: 'All claims verified against active workspace PDFs via CampusDocs CitationValidator.',
        narration_script:
          'Every concept in this explainer video was grounded strictly in Unit 3 TCP pages 4 through 7 and Lecture 6 Congestion Control page 1 from your Computer Networks workspace.',
        duration_sec: 16,
        is_attribution_slide: true,
        cited_sources: [
          { file_name: 'Unit3_TCP.pdf', page_number: 4 },
          { file_name: 'Unit3_TCP.pdf', page_number: 6 },
          { file_name: 'Lecture06_CongestionControl.pdf', page_number: 1 },
        ],
      },
    ],
    download_url: '#mock-mp4',
    error_message: null,
    created_at: minsAgo(15),
  },
];

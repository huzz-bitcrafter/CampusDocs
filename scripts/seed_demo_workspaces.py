"""Seed live default, subject, and featured workspaces + real demo PDFs + real Gemini chats."""

from __future__ import annotations

import argparse
import json
from pathlib import Path
import time
from typing import Any

import httpx
import pymupdf

REPO_ROOT = Path(__file__).resolve().parents[1]
FIXTURES_DIR = REPO_ROOT / "data" / "poc_fixtures"
SOURCE_REPORTS_DIR = REPO_ROOT / "docs" / "source-reports"


def _write_multipage_pdf(path: Path, header: str, pages: list[tuple[str, str]], *, overwrite: bool = False) -> Path:
    if path.exists() and not overwrite:
        return path
    path.parent.mkdir(parents=True, exist_ok=True)
    doc = pymupdf.open()
    total = len(pages)
    for idx, (section_title, body) in enumerate(pages, start=1):
        page = doc.new_page()
        full_text = f"{header} (Page {idx} of {total})\n{section_title}\n\n{body}"
        page.insert_textbox(pymupdf.Rect(50, 50, 545, 750), full_text, fontsize=10.5)
    doc.save(path)
    doc.close()
    return path


def _write_sparse_quality_pdf(
    path: Path,
    header: str,
    rich_pages: list[tuple[str, str]],
    sparse_pages: list[str],
    *,
    overwrite: bool = False,
) -> Path:
    """Write a PDF where >30% of pages contain <50 cleaned chars to trigger low_quality_warning."""
    if path.exists() and not overwrite:
        return path
    path.parent.mkdir(parents=True, exist_ok=True)
    doc = pymupdf.open()
    total = len(rich_pages) + len(sparse_pages)
    for idx, (section_title, body) in enumerate(rich_pages, start=1):
        page = doc.new_page()
        full_text = f"{header} (Page {idx} of {total})\n{section_title}\n\n{body}"
        page.insert_textbox(pymupdf.Rect(50, 50, 545, 750), full_text, fontsize=10.5)
    for short_text in sparse_pages:
        page = doc.new_page()
        page.insert_textbox(pymupdf.Rect(50, 50, 545, 750), short_text, fontsize=10.5)
    doc.save(path)
    doc.close()
    return path


def _write_scanned_no_text_pdf(path: Path, *, overwrite: bool = False) -> Path:
    """Create a 2-page image-only PDF (0 selectable text chars, raster image embedded)."""
    if path.exists() and not overwrite:
        return path
    path.parent.mkdir(parents=True, exist_ok=True)
    pix = pymupdf.Pixmap(pymupdf.csRGB, pymupdf.IRect(0, 0, 120, 120), False)
    pix.clear_with(230)
    png_bytes = pix.tobytes("png")
    doc = pymupdf.open()
    for _ in range(2):
        page = doc.new_page()
        page.insert_image(pymupdf.Rect(72, 72, 420, 420), stream=png_bytes)
    doc.save(path)
    doc.close()
    return path


def _write_encrypted_pdf(path: Path, *, overwrite: bool = False) -> Path:
    """Create a password-protected AES-256 PDF triggering PDF_ENCRYPTED on ingestion."""
    if path.exists() and not overwrite:
        return path
    path.parent.mkdir(parents=True, exist_ok=True)
    doc = pymupdf.open()
    for idx in range(1, 3):
        page = doc.new_page()
        page.insert_textbox(
            pymupdf.Rect(50, 50, 545, 750),
            f"CS304 Locked Exam Answer Key — Confidential Page {idx}",
            fontsize=11,
        )
    doc.save(
        path,
        encryption=pymupdf.PDF_ENCRYPT_AES_256,
        owner_pw="campusdocs_owner_2025",
        user_pw="campusdocs_student_2025",
    )
    doc.close()
    return path


def ensure_academic_demo_pdfs(*, refresh: bool = True) -> dict[str, Path]:
    """Build complete multi-page university lecture note PDFs under gitignored data/poc_fixtures/."""
    FIXTURES_DIR.mkdir(parents=True, exist_ok=True)

    # 1. Computer Networks (CS302) — 6 files matching Downloads/campusdocs INITIAL_DOCUMENTS + full suggestion coverage
    unit3_tcp = _write_multipage_pdf(
        FIXTURES_DIR / "Unit3_TCP.pdf",
        "CS302 Computer Networks — Unit 3: Transport Layer Protocols",
        [
            (
                "3.1 TCP Three-Way Handshake & Connection Establishment",
                "Transmission Control Protocol (TCP, RFC 9293) provides reliable, connection-oriented, full-duplex "
                "ordered byte-stream delivery over best-effort IP.\n\n"
                "Step-by-Step Packet Sequence of a TCP Three-Way Handshake (SYN, SYN-ACK, ACK):\n"
                "Step 1: Client enters SYN_SENT and sends a SYN segment (SYN flag = 1, ACK = 0) with a randomized "
                "32-bit Initial Sequence Number seq = x (ISN randomization prevents blind sequence spoofing; "
                "SYN cookies encode MSS + timestamp into server ISN to mitigate SYN-flood attacks without exhausting half-open backlog queues).\n"
                "Step 2: Server allocates TCB state (or computes SYN cookie), enters SYN_RCVD, and sends SYN-ACK "
                "(SYN = 1, ACK = 1) carrying seq = y, ack = x + 1, and advertised Receive Window rwnd.\n"
                "Step 3: Client transitions to ESTABLISHED and sends ACK carrying seq = x + 1, ack = y + 1 (and may "
                "piggyback first HTTP/TLS application bytes). Upon receiving this ACK, server enters ESTABLISHED.",
            ),
            (
                "3.2 Graceful Four-Way Connection Teardown & TIME_WAIT",
                "Half-Close Semantics: Because TCP is full-duplex, each direction closes independently.\n"
                "- Active closer sends FIN (seq = u), enters FIN_WAIT_1 -> receives ACK (ack = u + 1), enters FIN_WAIT_2.\n"
                "- Passive closer enters CLOSE_WAIT, flushes final bytes, then sends its own FIN (seq = v, LAST_ACK).\n"
                "- Active closer replies ACK (ack = v + 1) and enters TIME_WAIT for 2 * MSL (Maximum Segment Lifetime, ~60-120s) "
                "so stray delayed segments from the closed incarnation expire before a new socket reuses the 4-tuple.",
            ),
            (
                "3.3 TCP Segment Header Fields & Multiplexing",
                "20-byte minimum header structure:\n"
                "- Source Port (16 bits) + Destination Port (16 bits): demultiplexing using 4-tuple (src IP, src port, dst IP, dst port).\n"
                "- Sequence Number (32 bits): byte offset of first payload octet in this segment.\n"
                "- Acknowledgment Number (32 bits): cumulative next expected byte from peer.\n"
                "- Control Flags (SYN, ACK, FIN, RST, PSH, URG) + 16-bit Window Size (scaled by Window Scale option RFC 7323) + 16-bit Checksum.",
            ),
            (
                "3.4 Key RTT Estimation Formulas & Sliding Window Flow Control",
                "Key Formulas & Definitions:\n"
                "- EstimatedRTT = (1 - alpha) * EstimatedRTT + alpha * SampleRTT, alpha = 0.125 (Jacobson EWMA).\n"
                "- DevRTT = (1 - beta) * DevRTT + beta * |SampleRTT - EstimatedRTT|, beta = 0.25.\n"
                "- Retransmission Timeout Interval: RTO = EstimatedRTT + 4 * DevRTT (exponentially doubles on timeout).\n"
                "- Receiver Flow Control Window: rwnd = RcvBuffer - (LastByteRcvd - LastByteRead).\n"
                "- In-Flight Bytes Constraint: LastByteSent - LastByteAcked <= min(cwnd, rwnd).\n"
                "Difference between Flow Control (rwnd) and Congestion Control (cwnd): rwnd is advertised by the receiver "
                "to prevent overwhelming receiver application buffers; cwnd is computed by the sender to avoid congesting intermediate network routers.",
            ),
            (
                "3.5 Slow Start vs Congestion Avoidance in the AIMD Sawtooth",
                "AIMD Sawtooth Mechanics:\n"
                "- Slow Start triggers on initial connection start (cwnd = 1 MSS, or IW10) and after an RTO timeout. "
                "Each ACK increments cwnd by 1 MSS -> exponential growth (cwnd doubles every RTT) until cwnd >= ssthresh.\n"
                "- Congestion Avoidance triggers once cwnd >= ssthresh: Additive Increase adds roughly 1 MSS per RTT "
                "(incrementing cwnd += MSS * (MSS / cwnd) on each non-duplicate ACK) until congestion loss occurs.",
            ),
            (
                "3.6 TCP Tahoe vs. TCP Reno on 3 Duplicate ACKs",
                "Duplicate ACK Handling:\n"
                "- Receiving 3 duplicate ACKs signals an isolated packet loss while subsequent segments still traverse the network.\n"
                "- TCP Tahoe treats 3 duplicate ACKs the same as a timeout: sets ssthresh = cwnd / 2 and resets cwnd = 1 MSS (Slow Start).\n"
                "- TCP Reno differentiates 3 duplicate ACKs from a severe RTO timeout: executes Fast Retransmit immediately, sets "
                "ssthresh = cwnd / 2, sets cwnd = ssthresh + 3 MSS (Fast Recovery), inflates cwnd by +1 MSS per extra dup ACK, and "
                "deflates to cwnd = ssthresh on receipt of the recovery ACK — avoiding pipeline drain.",
            ),
            (
                "3.7 Intra-AS (OSPF) & Inter-AS (BGP) Routing Algorithms",
                "Link-State vs Path-Vector Routing:\n"
                "- OSPF runs Dijkstra's shortest-path-first algorithm inside one Autonomous System over reliable LSA flooding.\n"
                "- BGP runs over TCP port 179 across Autonomous Systems, advertising AS-PATH + NEXT-HOP subject to local preference and export policies.",
            ),
            (
                "3.8 High-Yield Exam Concepts & Common Viva Mistakes",
                "Common Viva Conceptual Mistakes Tested in Exams:\n"
                "1. Confusing rwnd (flow control for receiver buffer) with cwnd (congestion control for bottleneck links).\n"
                "2. Assuming TCP Reno drops cwnd to 1 MSS on 3 duplicate ACKs — Reno only resets to 1 MSS on RTO timeout; on 3 dup ACKs it halves to ssthresh + 3 MSS.\n"
                "3. Forgetting that SYN and FIN flags consume 1 sequence number even with 0 payload bytes, whereas pure ACKs do not.",
            ),
        ],
        overwrite=refresh,
    )

    lec06_cc = _write_multipage_pdf(
        FIXTURES_DIR / "Lecture06_CongestionControl.pdf",
        "CS302 Computer Networks — Lecture 06: Congestion Control & AQM",
        [
            (
                "6.1 Core Congestion Window Equations & AIMD Fairness",
                "AIMD Fairness Proof Sketch:\n"
                "- Two flows sharing bottleneck capacity C oscillate along the efficiency line x1 + x2 = C and converge "
                "toward equal allocation x1 = x2 because additive increase (+1,+1) moves at 45 degrees while multiplicative "
                "decrease (x/2, x/2) preserves ratio toward the fairness ray.\n"
                "- Steady-State Throughput Equation: Avg Rate = 0.75 * W * MSS / RTT.\n"
                "- Mathis TCP Throughput Formula: Throughput approx (1.22 * MSS) / (RTT * sqrt(L)), where L is loss probability.",
            ),
            (
                "6.2 Worked Numeric Trace: TCP Tahoe vs Reno",
                "Worked RTT Trace (Initial ssthresh = 8 MSS):\n"
                "- RTT 1-4: Slow Start doubles cwnd: 1 -> 2 -> 4 -> 8 MSS (reaches ssthresh=8).\n"
                "- RTT 5-6: Congestion Avoidance grows linearly: 9 -> 10 MSS.\n"
                "- At RTT 6, cwnd = 10 MSS experiences 3 duplicate ACKs:\n"
                "  * TCP Tahoe: ssthresh = 5 MSS, cwnd = 1 MSS (Slow Start restart).\n"
                "  * TCP Reno: ssthresh = 5 MSS, Fast Retransmit lost segment, Fast Recovery cwnd = 5 + 3 = 8 MSS.",
            ),
            (
                "6.3 SACK (Selective Acknowledgments) & NewReno",
                "Limitations of Reno under Multiple Losses in One Window:\n"
                "- Classic Reno suffers when >=2 packets drop inside a single RTT window (partial ACKs exit Fast Recovery prematurely).\n"
                "- NewReno introduces a recover variable tracking the highest sequence sent before Fast Retransmit.\n"
                "- TCP SACK (RFC 2018) uses TCP header options listing contiguous received blocks so the sender retransmits only gaps.",
            ),
            (
                "6.4 Router AQM: RED & Explicit Congestion Notification (ECN)",
                "Active Queue Management:\n"
                "- Tail-drop queues cause global TCP synchronization (many flows halve cwnd simultaneously).\n"
                "- Random Early Detection (RED) tracks weighted queue depth avg_q between min_th and max_th and drops probabilistically.\n"
                "- ECN (RFC 3168) sets the CE (Congestion Experienced) IP codepoint and ECE/CWR TCP flags without losing packets.",
            ),
            (
                "6.5 Modern Congestion Control: CUBIC & BBR",
                "High-BDP (Bandwidth-Delay Product) Behavior:\n"
                "- TCP CUBIC grows cwnd as a cubic function of elapsed time since last loss event, probing slowly near plateau W_max "
                "and ramping rapidly afterwards — default in Linux kernels.\n"
                "- Google BBR models bottleneck bandwidth BtlBw and minimum propagation delay RTprop directly without relying on loss.",
            ),
            (
                "6.6 Congestion Control Viva Summary & Formula Sheet",
                "Key Exam Formulas & Takeaways:\n"
                "- Bandwidth-Delay Product BDP = B * RTT (minimum window bytes needed to keep pipe 100% full).\n"
                "- AIMD Efficiency-Fairness: additive increase preserves fairness deficit reduction; multiplicative decrease halves high-rate share fastest.",
            ),
        ],
        overwrite=refresh,
    )

    datalink = _write_multipage_pdf(
        FIXTURES_DIR / "Unit2_DataLink_Framing.pdf",
        "CS302 Computer Networks — Unit 2: Data Link Framing, CRC & ARQ",
        [
            (
                "2.1 Byte Stuffing vs. HDLC Bit Stuffing",
                "Framing Synchronization:\n"
                "- HDLC Bit Stuffing uses special 8-bit delimiter flag 01111110 (0x7E) at frame boundaries.\n"
                "- Sender rule: after any run of five consecutive '1' bits in payload data, automatically stuff a '0' bit.\n"
                "- Receiver rule: whenever five consecutive '1' bits arrive followed by '0', strip the stuffed '0'; if followed by '10', treat as boundary flag.\n"
                "- Example: payload 01111110 becomes stuffed 011111010.",
            ),
            (
                "2.2 CRC-32 Polynomial Error Detection",
                "Cyclic Redundancy Check Mechanics:\n"
                "- k-bit message polynomial M(x) is shifted left by r bits (x^r * M(x)) and divided modulo-2 (XOR without carry) "
                "by degree-r generator G(x).\n"
                "- Transmitted frame T(x) = x^r * M(x) XOR R(x) is guaranteed divisible by G(x).\n"
                "- IEEE 802.3 Ethernet uses 32-bit CRC-32 detecting all single-bit, double-bit, odd-weight errors, and any burst error <= 32 bits.",
            ),
            (
                "2.3 Stop-and-Wait ARQ Utilization Formula",
                "Channel Efficiency Equations:\n"
                "- Transmission time T_t = L / R; propagation delay T_p = d / s.\n"
                "- Ratio a = T_p / T_t. Stop-and-Wait maximum link utilization U = 1 / (1 + 2 * a).\n"
                "- Sliding window ARQ with window size W gives utilization min(1, W / (1 + 2 * a)).",
            ),
            (
                "2.4 Go-Back-N vs. Selective Repeat Sequence Space",
                "Window Size Constraints for n-bit sequence numbers (2^n total numbers):\n"
                "- Go-Back-N: receiver window = 1 -> maximum sender window W_s <= 2^n - 1 (cumulative ACKs; out-of-order frames discarded).\n"
                "- Selective Repeat: both sender and receiver buffer out-of-order frames -> W_s <= 2^(n-1) and W_r <= 2^(n-1) to avoid sequence wrap ambiguity.",
            ),
            (
                "2.5 Data Link Viva Questions & Common Mistakes",
                "Common Mistakes:\n"
                "1. Using modulo-2 subtraction vs normal integer subtraction in CRC long division (must use XOR!).\n"
                "2. Setting Selective Repeat window size to 2^n - 1 instead of 2^(n-1), which causes receiver old/new frame overlap.",
            ),
        ],
        overwrite=refresh,
    )

    wireshark_lab = _write_multipage_pdf(
        FIXTURES_DIR / "LabManual_Wireshark.pdf",
        "CS302 Computer Networks — Wireshark Packet Capture Lab Manual",
        [
            (
                "Lab 4.1 Essential Wireshark Display Filters",
                "Core Display Filter Syntax:\n"
                "- TCP Handshake SYN isolation: tcp.flags.syn == 1 and tcp.flags.ack == 0.\n"
                "- Complete SYN/SYN-ACK trace: tcp.flags.syn == 1.\n"
                "- Retransmissions & Duplicate ACKs: tcp.analysis.retransmission or tcp.analysis.duplicate_ack.\n"
                "- Single TCP conversation stream: tcp.stream eq 0.\n"
                "- Protocol & port filters: http.request.method == \"GET\" or dns.qry.name contains \"campus\".",
            ),
            (
                "Lab 4.2 Inspecting Sequence Numbers & Relative Offsets",
                "Decoding Wireshark Packet List vs Details:\n"
                "- Wireshark normalizes ISNs to Relative Sequence Number 0 by default so handshakes read SYN seq=0, SYN-ACK seq=0 ack=1, ACK seq=1 ack=1.\n"
                "- Raw 32-bit ISN can be restored via Preferences -> Protocols -> TCP -> disable Relative sequence numbers.",
            ),
            (
                "Lab 4.3 Time-Sequence (Stevens) & Window Scaling Graphs",
                "Analyzing Congestion Behavior Visually:\n"
                "- Statistics -> TCP Stream Graphs -> Time Sequence (Stevens) plots sequence advancement against seconds, exposing sawtooth plateaus during packet loss.\n"
                "- Window Scaling factor from SYN options (Wireshark shows Calculated Window Size = Header Window * 2^Shift).",
            ),
            (
                "Lab 4.4 Wireshark Viva Checkpoints & Common Errors",
                "Frequent Lab Viva Pitfalls:\n"
                "1. Confusing Capture Filters (BPF syntax like 'tcp port 80') with Display Filters (Wireshark syntax like 'tcp.port == 80').\n"
                "2. Measuring TLS payload inside HTTPS without SSLKEYLOGFILE — transport headers stay visible while HTTP bodies remain encrypted.",
            ),
        ],
        overwrite=refresh,
    )

    midterm_qbank = _write_sparse_quality_pdf(
        FIXTURES_DIR / "Midterm_QuestionBank.pdf",
        "CS302 Computer Networks — Midterm Question Bank (Draft Scan Export)",
        [
            (
                "Part A High-Yield Transport & Congestion Questions",
                "Q1: Compute RTO after SampleRTT = 140 ms given previous EstimatedRTT = 100 ms and DevRTT = 10 ms.\n"
                "Solution: EstimatedRTT = 0.875*100 + 0.125*140 = 105 ms; DevRTT = 0.75*10 + 0.25*|140-105| = 16.25 ms; RTO = 105 + 4*16.25 = 170 ms.\n\n"
                "Q2: Why does TCP use a three-way rather than two-way handshake? Old delayed SYN segments require explicit round-trip verification of sequence numbers in both directions.",
            ),
            (
                "Part B Framing & Routing Short Answer Bank",
                "Q3: Stuff bits into 1111101111110 -> insert 0 after each run of 5 ones -> 111110011111010.\n"
                "Q4: OSPF runs Dijkstra within one AS; BGP selects inter-AS routes over TCP port 179.",
            ),
        ],
        [
            "CS302 Rough Notes p.3",
            "CS302 Answer Scratch p.4",
        ],
        overwrite=refresh,
    )

    scanned_notes = _write_scanned_no_text_pdf(
        FIXTURES_DIR / "Scanned_Handwritten_Notes.pdf",
        overwrite=refresh,
    )

    # 2. Operating Systems (CS306) — 3 files (4 pages each, matching mockData)
    os_deadlock = _write_multipage_pdf(
        FIXTURES_DIR / "Unit4_Deadlocks_Bankers.pdf",
        "CS306 Operating Systems — Unit 4: Deadlocks & Banker's Safety Algorithm",
        [
            (
                "4.1 Coffman's Four Necessary Conditions for Deadlock",
                "A set of processes is deadlocked when every process waits for a resource held by another process in the set. "
                "All four Coffman conditions MUST hold simultaneously for deadlock to be possible:\n"
                "1. Mutual Exclusion: At least one resource is held in non-sharable mode (only one process uses it at a time).\n"
                "2. Hold and Wait: A process holds at least one allocated resource while blocked waiting for additional resources.\n"
                "3. No Preemption: Resources cannot be forcibly revoked; they are released only voluntarily upon completion.\n"
                "4. Circular Wait: A closed waiting cycle {P0 -> P1 -> ... -> Pn -> P0} exists.\n\n"
                "Deadlock Prevention: imposing strict global lock hierarchy numbering R(Ri) < R(Rj) breaks Circular Wait.",
            ),
            (
                "4.2 Dijkstra's Banker's Safety Algorithm — Allocation Matrix Step-Through",
                "Data Structures for n processes and m resource types:\n"
                "- Available[j]: free instances of resource j.\n"
                "- Max[i][j]: maximum declared demand of process Pi.\n"
                "- Allocation[i][j]: instances currently allocated to process Pi.\n"
                "- Formula: Need[i][j] = Max[i][j] - Allocation[i][j].\n\n"
                "Worked 5-Process Allocation Matrix (Total A=10, B=5, C=7; initially Available = [3, 3, 2]):\n"
                "- P0: Allocation=[0,1,0], Max=[7,5,3] -> Need=[7,4,3]\n"
                "- P1: Allocation=[2,0,0], Max=[3,2,2] -> Need=[1,2,2]\n"
                "- P2: Allocation=[3,0,2], Max=[9,0,2] -> Need=[6,0,0]\n"
                "- P3: Allocation=[2,1,1], Max=[2,2,2] -> Need=[0,1,1]\n"
                "- P4: Allocation=[0,0,2], Max=[4,3,3] -> Need=[4,3,1]\n\n"
                "Safety Step-by-Step Execution (Initialize Work = [3, 3, 2], Finish = [F, F, F, F, F]):\n"
                "Step 1: P0 Need [7,4,3] > Work [3,3,2] (skip). P1 Need [1,2,2] <= Work [3,3,2] (RUN P1 -> Work = [5,3,2], Finish[P1]=T).\n"
                "Step 2: P2 Need [6,0,0] > Work [5,3,2] (skip). P3 Need [0,1,1] <= Work [5,3,2] (RUN P3 -> Work = [7,4,3], Finish[P3]=T).\n"
                "Step 3: P4 Need [4,3,1] <= Work [7,4,3] (RUN P4 -> Work = [7,4,5], Finish[P4]=T).\n"
                "Step 4: Revisit P0 Need [7,4,3] <= Work [7,4,5] (RUN P0 -> Work = [7,5,5], Finish[P0]=T).\n"
                "Step 5: Revisit P2 Need [6,0,0] <= Work [7,5,5] (RUN P2 -> Work = [10,5,7], Finish[P2]=T).\n"
                "Result: System is in a SAFE STATE with safe execution sequence <P1, P3, P4, P0, P2>.",
            ),
            (
                "4.3 Resource-Request Algorithm & RAG Cycle vs Knot",
                "Banker's Resource-Request Steps for Request_i:\n"
                "1. Verify Request_i <= Need_i (else error: exceeded max claim).\n"
                "2. Verify Request_i <= Available (else Pi must wait).\n"
                "3. Pretend allocation: Available -= Request_i, Allocation_i += Request_i, Need_i -= Request_i, then invoke Safety Algorithm.\n"
                "4. Resource Allocation Graph (RAG): cycle is necessary & sufficient ONLY for single-instance resources; for multi-instance resources, a cycle is necessary but NOT sufficient (deadlock iff a knot forms).",
            ),
            (
                "4.4 Deadlock Formulas & Common Viva Conceptual Mistakes",
                "Exam Formulas & Viva Pitfalls:\n"
                "- Deadlock-Free Minimum Resources Formula for n processes each requesting up to k units: R_min = n*(k - 1) + 1.\n"
                "- Common Viva Mistake: confusing an unsafe state with an immediately deadlocked state — an unsafe state MAY lead to deadlock if processes claim remaining Need together, whereas deadlock has already frozen processes.",
            ),
        ],
        overwrite=refresh,
    )

    os_paging = _write_multipage_pdf(
        FIXTURES_DIR / "Virtual_Memory_Paging.pdf",
        "CS306 Operating Systems — Unit 5: Virtual Memory, TLB & Page Replacement",
        [
            (
                "5.1 Virtual Address Translation & Multi-Level Page Tables",
                "Paged Address Decomposition:\n"
                "- Virtual address splits into Page Number p and Page Offset d. For page size P = 4 KB = 2^12, d uses lower 12 bits.\n"
                "- Single flat 32-bit page tables take 4 MB per process; two-level or four-level radix tables allocate inner tables on demand for sparse virtual spaces.",
            ),
            (
                "5.2 TLB Effective Access Time (EAT) Formula",
                "Key EAT Formula & Example:\n"
                "- Given TLB hit ratio alpha (0 <= alpha <= 1), TLB lookup latency epsilon, and main RAM cycle time m:\n"
                "  EAT = alpha * (epsilon + m) + (1 - alpha) * (epsilon + 2 * m).\n"
                "- Worked Example: alpha = 0.98, epsilon = 1 ns, m = 100 ns -> EAT = 0.98*(101) + 0.02*(201) = 103.0 ns.",
            ),
            (
                "5.3 Belady's Anomaly: Why FIFO Suffers While LRU Is Immune",
                "FIFO vs. LRU Page Replacement:\n"
                "- Belady's Anomaly occurs when increasing physical RAM frames causes MORE page faults.\n"
                "- Classical reference string: R = 1, 2, 3, 4, 1, 2, 5, 1, 2, 3, 4, 5. Under FIFO: 3 frames = 9 faults, 4 frames = 10 faults (increases!).\n"
                "- Why FIFO fails: FIFO evicts by arrival age and violates the stack inclusion property.\n"
                "- Why LRU NEVER exhibits Belady's anomaly: LRU and Optimal (OPT) are stack algorithms satisfying the Inclusion Property "
                "Cache(k, t) subset of Cache(k + 1, t) at every access step t, so adding frames monotonically reduces or preserves faults.",
            ),
            (
                "5.4 Thrashing, Working-Set Model & Viva Pitfalls",
                "Thrashing Prevention & Formulas:\n"
                "- Thrashing happens when sum of active working sets D = sum WSS_i exceeds total physical frames m, crashing CPU utilization.\n"
                "- Common Viva Mistake: forgetting that Page Fault Handler traps to kernel mode via MMU hardware fault and writes dirty victim frames back to swap iff dirty bit M = 1.",
            ),
        ],
        overwrite=refresh,
    )

    os_sched = _write_multipage_pdf(
        FIXTURES_DIR / "CPU_Scheduling_Algos.pdf",
        "CS306 Operating Systems — Unit 3: CPU Scheduling & Synchronization",
        [
            (
                "3.1 CPU Scheduling Metrics & Equations",
                "Core Formulas:\n"
                "- Turnaround Time = Completion Time - Arrival Time.\n"
                "- Waiting Time = Turnaround Time - CPU Burst Time.\n"
                "- Response Time = First Dispatch Time - Arrival Time.\n"
                "- Exponential Averaging Burst Predictor: tau_{n+1} = alpha * t_n + (1 - alpha) * tau_n.",
            ),
            (
                "3.2 FCFS Convoy Effect vs. Preemptive SRTF Optimality",
                "Non-Preemptive vs Preemptive Comparisons:\n"
                "- FCFS causes the convoy effect when several short I/O-bound processes queue behind one long CPU-bound process.\n"
                "- Shortest Remaining Time First (SRTF, preemptive SJF) is provably optimal for minimizing average waiting time, though long tasks risk starvation unless aging is applied.",
            ),
            (
                "3.3 Round Robin, MLFQ & Linux Completely Fair Scheduler (CFS)",
                "Interactive & Kernel Schedulers:\n"
                "- Round Robin enforces bounded response latency using time quantum q (too small -> high context-switch overhead; too large -> degrades into FCFS).\n"
                "- Multilevel Feedback Queue (MLFQ) dynamically lowers priority of CPU-bound tasks and boosts I/O-bound tasks.\n"
                "- Linux CFS stores runnable tasks in a Red-Black Tree keyed by vruntime (weighted by nice priority), picking leftmost minimum vruntime.",
            ),
            (
                "3.4 Synchronization, Priority Inversion & Viva Pitfalls",
                "Priority Inheritance & Semaphores:\n"
                "- Priority Inversion occurs when a high-priority task waits on a mutex held by a low-priority task that is preempted by medium-priority tasks; solved via Priority Inheritance Protocol.\n"
                "- Common Viva Mistake: confusing busy-wait spinlocks (justified on multicore short critical sections) with blocking mutexes (preferable on uniprocessors).",
            ),
        ],
        overwrite=refresh,
    )

    # 3. DBMS & SQL Query Optimization (CS304) — 4 files matching Downloads/campusdocs INITIAL_DOCUMENTS
    dbms_norm = _write_multipage_pdf(
        FIXTURES_DIR / "Unit2_Normalization_BCNF.pdf",
        "CS304 Database Management Systems — Unit 2: Normalization & Functional Dependencies",
        [
            (
                "2.1 Functional Dependencies & Armstrong's Inference Axioms",
                "Core FD Axioms & Attribute Closure:\n"
                "- Armstrong's Sound & Complete Axioms: Reflexivity (Y subset X => X -> Y), Augmentation (X -> Y => XZ -> YZ), Transitivity (X -> Y, Y -> Z => X -> Z).\n"
                "- Derived Rules: Union, Decomposition, Pseudo-transitivity.\n"
                "- Attribute Closure X+ computes all attributes functionally determined by X in O(|F| * |attrs|) to identify candidate keys.",
            ),
            (
                "2.2 Normal Forms Hierarchy: 1NF, 2NF, 3NF, BCNF",
                "Formal Definitions:\n"
                "- 2NF eliminates partial dependencies of non-prime attributes on proper subsets of a composite candidate key.\n"
                "- 3NF: For every non-trivial FD X -> Y, either X is a superkey OR Y is a prime attribute (member of at least one candidate key).\n"
                "- BCNF (Boyce-Codd Normal Form): For every non-trivial FD X -> Y, X MUST be a superkey — zero redundancy from non-superkey determinants.",
            ),
            (
                "2.3 Compare 3NF and BCNF: Dependency-Preserving Worked Example",
                "Trade-Off Analysis with Worked Relation R(City, Street, Zip):\n"
                "- Functional Dependencies: F = {City, Street -> Zip; Zip -> City}. Candidate keys: {City, Street}, {Street, Zip}.\n"
                "- R is already in 3NF because for Zip -> City, City is a prime attribute -> BOTH lossless join AND dependency preservation hold.\n"
                "- R violates BCNF because determinant Zip is NOT a superkey.\n"
                "- BCNF Decomposition yields R1(Zip, City) and R2(Zip, Street): Lossless join holds (R1 intersect R2 = Zip -> City is key of R1), "
                "HOWEVER dependency {City, Street -> Zip} spans both R1 and R2 and is LOST (not dependency-preserving).",
            ),
            (
                "2.4 Lossless Join Verification & Canonical Cover Fc",
                "Binary Decomposition Lossless-Join Test:\n"
                "- Decomposing R into (R1, R2) is lossless iff (R1 intersect R2) -> R1 OR (R1 intersect R2) -> R2 follows from F+.\n"
                "- Minimal / Canonical Cover Fc removes extraneous attributes from LHS/RHS and merges common LHS FDs before 3NF synthesis algorithm.",
            ),
            (
                "2.5 Normalization Viva Questions & Common Conceptual Mistakes",
                "Common Viva Mistakes:\n"
                "1. Claiming every BCNF decomposition preserves all functional dependencies — BCNF guarantees lossless join, NOT dependency preservation (unlike 3NF synthesis).\n"
                "2. Ignoring multi-valued dependencies (4NF: X ->-> Y requires X superkey).",
            ),
        ],
        overwrite=refresh,
    )

    bplus_trees = _write_multipage_pdf(
        FIXTURES_DIR / "Lecture09_BPlus_Trees.pdf",
        "CS304 Database Management Systems — Lecture 09: B+ Tree Indexing & Storage",
        [
            (
                "9.1 Why Relational Databases Prefer B+ Trees over B-Trees",
                "B+ Tree vs. B-Tree Architectural Comparison:\n"
                "1. No Data Pointers in Internal Nodes: B+ internal nodes store ONLY routing search keys + child pointers, leaving more bytes per 4KB/8KB disk page "
                "and achieving much higher fan-out (smaller tree height = fewer disk I/Os).\n"
                "2. Sequential Linked Leaves for Range Scans: All records (or RIDs) reside at the uniform leaf level connected via bidirectional next/prev pointers, "
                "turning BETWEEN/ORDER BY range queries into fast sequential leaf scans without internal backtracking.",
            ),
            (
                "9.2 Branching Factor, Fan-Out & Height Formulas",
                "Worked Storage Capacity Calculation:\n"
                "- Let disk block B = 4096 bytes, search key K = 12 bytes, child pointer P = 8 bytes.\n"
                "- Internal node capacity order p satisfies: p * P + (p - 1) * K <= B -> p * 8 + (p - 1) * 12 <= 4096 -> 20p <= 4108 -> p = 205 children!\n"
                "- Height for N leaf entries with average 67% occupancy (~137 entries/leaf): 3 levels index over 2.5 million tuples (137 * 137^2 = 2.57M).",
            ),
            (
                "9.3 Insertion Split & Deletion Underflow Mechanics",
                "Balanced Height Maintenance:\n"
                "- Every non-root internal node maintains between ceil(p/2) and p pointers; leaf nodes keep >= floor((p-1)/2) entries.\n"
                "- Leaf split copies middle key up to parent (unlike B-Tree internal split which pushes middle key cleanly up) so every search terminates cleanly at leaf level.",
            ),
            (
                "9.4 Indexing Viva Pitfalls & Clustered vs. Unclustered Indexes",
                "Common Viva Mistakes:\n"
                "1. Confusing B+ leaf copy-up with internal node push-up during node splits.\n"
                "2. Assuming secondary unclustered indexes help wide range scans — random heap tuple fetches can be slower than a sequential table scan once selectivity exceeds ~10%.",
            ),
        ],
        overwrite=refresh,
    )

    sql_acid = _write_multipage_pdf(
        FIXTURES_DIR / "SQL_Transactions_ACID.pdf",
        "CS304 Database Management Systems — Unit 4: ACID, Strict 2PL & Recovery",
        [
            (
                "4.1 ACID Transaction Properties Grounded in Database Engines",
                "Four Core Transaction Guarantees:\n"
                "- Atomicity: All writes of a transaction either commit completely or are rolled back cleanly via Write-Ahead Logging (WAL) UNDO records.\n"
                "- Consistency: Transactions transform the database from one invariant-valid state (PK, FK, CHECK) to another.\n"
                "- Isolation: Concurrent interleaving produces effects equivalent to a serial execution order.\n"
                "- Durability: Committed updates persist across crashes because WAL REDO records flush to stable storage before COMMIT acknowledgment.",
            ),
            (
                "4.2 Conflict Serializability & Precedence Graphs",
                "Testing Concurrent Schedules:\n"
                "- Two operations conflict iff from different transactions, accessing the same data item, and at least one is a Write (RW, WR, WW).\n"
                "- Draw directed edge Ti -> Tj in the precedence graph whenever an operation of Ti precedes and conflicts with Tj.\n"
                "- Theorem: A schedule is conflict serializable if and only if its precedence graph is acyclic (topological order gives equivalent serial schedule).",
            ),
            (
                "4.3 How Strict Two-Phase Locking (Strict 2PL) Prevents Cascading Aborts",
                "Basic 2PL vs. Strict 2PL:\n"
                "- Basic 2PL guarantees conflict serializability (Growing Phase acquires Shared S / Exclusive X locks; Shrinking Phase only releases locks). "
                "However, releasing X-locks early allows Tj to read Ti's uncommitted write (dirty read) and forces cascading aborts if Ti aborts!\n"
                "- Strict 2PL enforces a stricter invariant: ALL Exclusive (X) write locks (and typically all locks in Rigorous 2PL) are held UNTIL COMMIT OR ABORT completes.\n"
                "- Result: Dirty reads become impossible, schedules are guaranteed strict and recoverable, and cascading aborts are completely eliminated.",
            ),
            (
                "4.4 ARIES WAL Recovery & DBMS Deadlock Prevention",
                "Recovery & Lock Contention:\n"
                "- ARIES three recovery passes: Analysis (identify dirty pages & active loser transactions at crash), Redo (repeating history forward), Undo (rollback losers backward via CLRs).\n"
                "- Timestamp Deadlock Prevention: Wait-Die (older waits for younger, younger aborts/dies) and Wound-Wait (older preempts/wounds younger, younger waits) prevent wait cycles.",
            ),
        ],
        overwrite=refresh,
    )

    locked_key = _write_encrypted_pdf(
        FIXTURES_DIR / "Locked_ExamKey_2025.pdf",
        overwrite=refresh,
    )

    # 4. ECE Semester 4 (EC401)
    ece_sem4 = _write_multipage_pdf(
        FIXTURES_DIR / "ECE401_Communication_Microprocessors.pdf",
        "EC401 ECE Semester 4 — Analog Communication & 8086 Microprocessors",
        [
            (
                "4.1 Key Amplitude & Frequency Modulation Formulas & Definitions",
                "High-Yield Exam Concepts & Equations:\n"
                "- AM Wave Equation: s(t) = Ac * (1 + mu * cos(2*pi*fm*t)) * cos(2*pi*fc*t), modulation index mu = Am / Ac.\n"
                "- AM Power Efficiency Formula: eta = mu^2 / (2 + mu^2) (maximum 33.3% when mu = 1; carrier holds 2/3 power).\n"
                "- Total AM Power: Pt = Pc * (1 + mu^2 / 2); AM Bandwidth = 2 * fm.\n"
                "- FM Modulation Index: beta = delta_f / fm; Carson's Rule Bandwidth Formula: BW_FM = 2 * (delta_f + fm) = 2 * (beta + 1) * fm.\n"
                "- Superheterodyne Image Frequency Formula: f_image = f_carrier + 2 * f_IF.",
            ),
            (
                "4.2 8086 Segmented Addressing, EM Poynting Vector & Viva Mistakes",
                "Microprocessor & EM Formulas + Common Viva Mistakes:\n"
                "- 8086 Physical Address Formula: Physical_Address = (Segment_Register * 16) + Offset (20-bit address bus addresses 1 MB).\n"
                "- Minimum vs Maximum Mode: MN/MX = 1 selects single-processor Minimum mode; MN/MX = 0 uses 8288 Bus Controller.\n"
                "- Poynting Vector Power Density Formula: S = E x H (Watts / m^2).\n"
                "- Common Viva Mistake: confusing DSB-SC (suppressed carrier, coherent demodulator needed) with standard AM (envelope detector works iff mu <= 1).",
            ),
        ],
        overwrite=refresh,
    )

    # 5. Digital Signal Processing (EC501)
    dsp_notes = _write_multipage_pdf(
        FIXTURES_DIR / "EC501_DSP_FFT_Filters.pdf",
        "EC501 Digital Signal Processing — DFT, Radix-2 FFT & Filter Design",
        [
            (
                "5.1 Discrete Fourier Transform & Radix-2 FFT Complexity",
                "High-Yield Concepts, Key Formulas & Definitions:\n"
                "- N-Point DFT Formula: X[k] = sum_{n=0}^{N-1} x[n] * W_N^{kn}, where twiddle factor W_N = exp(-j * 2 * pi / N).\n"
                "- Radix-2 DIT FFT reduces direct DFT complexity O(N^2) down to (N/2) * log2(N) complex multiplications via butterfly stages.\n"
                "- Parseval's Energy Theorem: sum |x[n]|^2 = (1/N) * sum |X[k]|^2.",
            ),
            (
                "5.2 FIR Linear-Phase, Bilinear Transform & Viva Mistakes",
                "Filter Formulas & Common Viva Conceptual Mistakes:\n"
                "- Linear-Phase FIR Symmetry Condition: h[n] = h[N - 1 - n] produces constant group delay (N - 1) / 2.\n"
                "- Bilinear Transform Formula (frequency-warping free of aliasing): s = (2 / T) * (1 - z^{-1}) / (1 + z^{-1}), "
                "pre-warping analog frequency Omega = (2 / T) * tan(omega / 2).\n"
                "- Common Viva Mistake: confusing circular convolution in N-point DFT multiplication with linear convolution unless sequences are zero-padded to L >= N1 + N2 - 1.",
            ),
        ],
        overwrite=refresh,
    )

    # 6. Digital Electronics (EC302), Signals & Systems (EC404), Engineering Math (MA202), Starter Formulas (STUDY101)
    dig_elec = _write_multipage_pdf(
        FIXTURES_DIR / "EC302_KMap_FSM_Notes.pdf",
        "EC302 Digital Electronics — Boolean Laws, K-Maps & Sequential FSMs",
        [
            (
                "3.1 High-Yield Boolean Laws, K-Maps & Flip-Flop Equations",
                "Key Formulas & Definitions:\n"
                "- De Morgan's Laws: ~(A * B) = ~A + ~B and ~(A + B) = ~A * ~B.\n"
                "- 4-Variable Karnaugh Map Gray-Code Ordering: 00, 01, 11, 10 guarantees adjacent prime implicant cells differ by 1 bit.\n"
                "- JK Flip-Flop Characteristic Formula: Q_next = J*(~Q) + (~K)*Q; Race-around condition occurs when J=K=1 over long clock high pulse (solved by Master-Slave or edge-triggering).\n"
                "- D Flip-Flop: Q_next = D; T Flip-Flop: Q_next = T XOR Q.",
            ),
            (
                "3.2 Moore vs. Mealy FSM Design & Common Viva Mistakes",
                "Sequential Logic & Viva Checkpoints:\n"
                "- Moore FSM outputs depend strictly on present state (glitch-free synchronous transitions); Mealy FSM outputs depend on present state AND current inputs (typically requires fewer states).\n"
                "- Common Viva Mistake: violating setup time t_su + propagation delay bounds when calculating max clock frequency f_max = 1 / (t_clk_to_q + t_comb + t_su).",
            ),
        ],
        overwrite=refresh,
    )

    sig_sys = _write_multipage_pdf(
        FIXTURES_DIR / "EC404_Signals_Transforms.pdf",
        "EC404 Signals & Systems — LTI Convolution, Fourier, Laplace & Z-Transforms",
        [
            (
                "4.1 Key LTI Convolution, Stability & Transform Formulas",
                "Key Formulas & Definitions:\n"
                "- Continuous LTI Convolution Integral: y(t) = integral_{-inf}^{inf} x(tau) * h(t - tau) dtau.\n"
                "- BIBO Stability Condition: continuous LTI is stable iff integral |h(t)| dt < inf (discrete iff sum |h[n]| < inf).\n"
                "- Unilateral Laplace Transform: X(s) = integral_{0}^{inf} x(t) * e^{-st} dt; causal LTI stable iff all poles satisfy Re(s) < 0.\n"
                "- Z-Transform: X(z) = sum_{n=-inf}^{inf} x[n] * z^{-n}; causal discrete LTI BIBO stable iff ROC includes |z| = 1 (all poles satisfy |p_k| < 1).",
            ),
            (
                "4.2 Sampling Theorem & Common Viva Conceptual Mistakes",
                "High-Yield Exam Concepts & Common Viva Mistakes:\n"
                "- Nyquist-Shannon Sampling Condition: f_s > 2 * f_max prevents spectral aliasing.\n"
                "- Common Viva Mistake: forgetting that Region of Convergence (ROC) in Laplace/Z transforms NEVER contains any pole and determines causality (right-sided ROC) vs stability (contains jw axis or unit circle).",
            ),
        ],
        overwrite=refresh,
    )

    eng_math = _write_multipage_pdf(
        FIXTURES_DIR / "MA202_LinearAlgebra_Prob_PDE.pdf",
        "MA202 Engineering Mathematics — Eigenvalues, Probability & PDEs",
        [
            (
                "2.1 Key Eigenvalue, Probability & PDE Formulas",
                "Key Formulas & Definitions:\n"
                "- Eigenvalue Equation: A*v = lambda*v; characteristic polynomial det(A - lambda*I) = 0; Sum(lambda_i) = Trace(A), Prod(lambda_i) = det(A).\n"
                "- Cayley-Hamilton Theorem: Every square matrix satisfies its own characteristic equation p(A) = 0.\n"
                "- Bayes' Conditional Probability Formula: P(A|B) = P(B|A) * P(A) / P(B).\n"
                "- Poisson Distribution Formula: P(X = k) = (lambda^k * e^{-lambda}) / k!, Mean = Variance = lambda.\n"
                "- 1D Heat PDE: du/dt = alpha^2 * d^2u/dx^2; 1D Wave PDE: d^2u/dt^2 = c^2 * d^2u/dx^2.",
            ),
            (
                "2.2 High-Yield Rank-Nullity & Common Viva Conceptual Mistakes",
                "Summary & Viva Pitfalls:\n"
                "- Rank-Nullity Theorem: rank(A) + nullity(A) = n columns.\n"
                "- Common Viva Mistake: assuming every n x n matrix is diagonalizable — a matrix is diagonalizable iff algebraic multiplicity equals geometric multiplicity for every eigenvalue (or it has n distinct eigenvalues / is real symmetric).",
            ),
        ],
        overwrite=refresh,
    )

    starter_defs = _write_multipage_pdf(
        FIXTURES_DIR / "CampusDocs_Formulas_and_Definitions.pdf",
        "STUDY101 General Coursework Reference — Key RAG, Cosine & Exam Study Concepts",
        [
            (
                "1.1 Core Definitions, Metrics & Formulas in CampusDocs",
                "Key Formulas & Definitions:\n"
                "- Chunking Configuration Formula: fixed character window W = 900 chars with overlap O = 120 chars; effective stride = 780 chars.\n"
                "- Cosine Similarity Formula (all-MiniLM-L6-v2 384-d L2-normalized vectors): sim(q, d) = dot(q, d) / (||q|| * ||d||) = 1 - cosine_distance.\n"
                "- Refusal Calibration Margin: MIN_SIMILARITY_THRESHOLD = 0.28 separates empirical in-scope similarity (0.5262-0.6209) from out-of-scope queries (<= 0.1957).\n"
                "- Cache Hit Rate Formula: cache_hit_rate = cached_assistant_messages / total_assistant_messages.\n"
                "- Strict Free-Tier Limits: 15 RPM, 1,500 RPD, 250,000 TPM; exponential backoff retries at 1s -> 2s -> 4s + jitter.",
            ),
            (
                "1.2 High-Yield Exam Concepts & Common Viva Mistakes",
                "High-Yield Workspace Architecture & Common Viva Questions:\n"
                "- Every subject workspace enforces strict metadata isolation via ChromaDB $and filtering on workspace_id AND selected active document_ids.\n"
                "- Common Viva Mistake: thinking higher vector top-k always improves RAG quality — overly large context windows trigger rate limits and dilute Gemini grounding, whereas strict 5,000-char caps + CitationValidator strip any unverified [n] markers before returning answers.",
            ),
        ],
        overwrite=refresh,
    )

    return {
        "roadmap": SOURCE_REPORTS_DIR / "CampusDocs_Development_Roadmap_Guide.pdf",
        "progress": SOURCE_REPORTS_DIR / "CampusDocs_Project_Progress_Report.pdf",
        "starter_defs": starter_defs,
        "unit3_tcp": unit3_tcp,
        "lec06_cc": lec06_cc,
        "datalink": datalink,
        "wireshark_lab": wireshark_lab,
        "midterm_qbank": midterm_qbank,
        "scanned_notes": scanned_notes,
        "os_deadlock": os_deadlock,
        "os_paging": os_paging,
        "os_sched": os_sched,
        "dbms_norm": dbms_norm,
        "bplus_trees": bplus_trees,
        "sql_acid": sql_acid,
        "locked_key": locked_key,
        "ece_sem4": ece_sem4,
        "dsp_notes": dsp_notes,
        "dig_elec": dig_elec,
        "sig_sys": sig_sys,
        "eng_math": eng_math,
    }


def _upload_and_wait(
    client: httpx.Client,
    api: str,
    headers: dict[str, str],
    workspace_id: str,
    pdf_path: Path,
    *,
    replace_existing: bool = True,
) -> dict[str, Any]:
    existing = client.get(f"{api}/workspaces/{workspace_id}/documents", headers=headers)
    existing.raise_for_status()
    for doc in existing.json():
        if doc["original_filename"] == pdf_path.name:
            if replace_existing:
                client.delete(f"{api}/workspaces/{workspace_id}/documents/{doc['id']}", headers=headers)
            elif doc["status"] in ("ready", "low_quality_warning", "failed"):
                return doc

    with pdf_path.open("rb") as fh:
        up = client.post(
            f"{api}/workspaces/{workspace_id}/documents",
            files=[("files", (pdf_path.name, fh.read(), "application/pdf"))],
            headers=headers,
        )
    up.raise_for_status()
    body = up.json()
    if not body["uploaded"]:
        raise RuntimeError(f"Failed upload {pdf_path.name}: {body['rejected']}")
    did = body["uploaded"][0]["id"]

    deadline = time.time() + 45.0
    while time.time() < deadline:
        docs = client.get(f"{api}/workspaces/{workspace_id}/documents", headers=headers).json()
        cur = next((d for d in docs if d["id"] == did), None)
        if cur and cur["status"] in ("ready", "low_quality_warning", "failed"):
            return cur
        time.sleep(0.35)
    raise TimeoutError(f"Timed out waiting for {pdf_path.name}")


def _seed_grounded_conversation(
    client: httpx.Client,
    api: str,
    headers: dict[str, str],
    workspace_id: str,
    questions: list[str],
    *,
    force_refresh: bool = False,
) -> list[dict[str, Any]]:
    convs = client.get(f"{api}/workspaces/{workspace_id}/conversations", headers=headers).json()
    existing_by_title = {c["title"]: c for c in convs}
    created_summaries: list[dict[str, Any]] = []

    for q in questions:
        prefix = q[:24]
        matched = next((c for t, c in existing_by_title.items() if t.startswith(prefix)), None)
        if matched is not None and not force_refresh:
            prior_msgs = client.get(
                f"{api}/workspaces/{workspace_id}/conversations/{matched['id']}/messages",
                headers=headers,
            ).json()
            has_grounded_reply = any(
                m["role"] == "assistant" and not m["insufficient_evidence"] and len(m["citations"]) > 0
                for m in prior_msgs
            )
            if has_grounded_reply:
                created_summaries.append(
                    {
                        "workspace_id": workspace_id,
                        "conversation_id": matched["id"],
                        "question": q,
                        "insufficient_evidence": False,
                        "citations": len(prior_msgs[-1]["citations"]),
                        "reused": True,
                    }
                )
                continue
            client.delete(
                f"{api}/workspaces/{workspace_id}/conversations/{matched['id']}",
                headers=headers,
            )
            convs = [c for c in convs if c["id"] != matched["id"]]
        elif matched is not None and force_refresh:
            client.delete(
                f"{api}/workspaces/{workspace_id}/conversations/{matched['id']}",
                headers=headers,
            )
            convs = [c for c in convs if c["id"] != matched["id"]]

        # Also clean up older mismatched/broken seeds in this workspace if any had insufficient_evidence=true
        reuse = next((c for c in convs if c["title"] == "New Study Conversation"), None)
        if reuse is not None:
            msgs = client.get(
                f"{api}/workspaces/{workspace_id}/conversations/{reuse['id']}/messages",
                headers=headers,
            ).json()
            if not msgs:
                cid = reuse["id"]
                reuse["title"] = "__used__"
            else:
                c_res = client.post(
                    f"{api}/workspaces/{workspace_id}/conversations",
                    json={"title": "New Study Conversation"},
                    headers=headers,
                )
                c_res.raise_for_status()
                cid = c_res.json()["id"]
        else:
            c_res = client.post(
                f"{api}/workspaces/{workspace_id}/conversations",
                json={"title": "New Study Conversation"},
                headers=headers,
            )
            c_res.raise_for_status()
            cid = c_res.json()["id"]

        q_res = client.post(
            f"{api}/workspaces/{workspace_id}/conversations/{cid}/query",
            json={"question": q, "input_mode": "text"},
            headers=headers,
        )
        if q_res.status_code != 200:
            raise RuntimeError(f"Seed query failed ({q_res.status_code}): {q_res.text}")
        q_body = q_res.json()
        asst = q_body["assistant_message"]
        created_summaries.append(
            {
                "workspace_id": workspace_id,
                "conversation_id": cid,
                "question": q,
                "insufficient_evidence": asst["insufficient_evidence"],
                "citations": len(asst["citations"]),
                "reused": False,
            }
        )
        if asst["insufficient_evidence"] or len(asst["citations"]) == 0:
            raise RuntimeError(
                f"Seed query failed grounding check for workspace={workspace_id} q={q!r}: {asst}"
            )
        time.sleep(4.2)
    return created_summaries


def seed_account(
    base_url: str,
    email: str,
    password: str,
    full_name: str,
    *,
    cleanup_temp_t3: bool = True,
    seed_chats: bool = True,
    force_refresh_docs: bool = True,
    force_refresh_chats: bool = False,
) -> dict[str, Any]:
    api = f"{base_url.rstrip('/')}/api/v1"
    pdfs = ensure_academic_demo_pdfs(refresh=True)
    summary: dict[str, Any] = {"email": email, "workspaces": {}, "documents": [], "chats": []}

    with httpx.Client(timeout=60.0, trust_env=False) as client:
        login = client.post(f"{api}/auth/login", json={"email": email, "password": password})
        if login.status_code == 401:
            reg = client.post(
                f"{api}/auth/register",
                json={"email": email, "full_name": full_name, "password": password},
            )
            reg.raise_for_status()
            token = reg.json()["access_token"]
        else:
            login.raise_for_status()
            token = login.json()["access_token"]

        headers = {"Authorization": f"Bearer {token}"}
        existing_ws = client.get(f"{api}/workspaces", headers=headers).json()

        # Remove ONLY disposable/temporary T3 scratch workspaces (never default STUDY101 or featured!)
        if cleanup_temp_t3:
            for w in list(existing_ws):
                if (
                    w["name"].startswith("T3 ") or w["subject_code"].startswith("CS40") or w["subject_code"] == "DEL999"
                ) and not w.get("is_featured") and w["subject_code"] != "STUDY101":
                    client.delete(f"{api}/workspaces/{w['id']}", headers=headers)
            existing_ws = client.get(f"{api}/workspaces", headers=headers).json()

        # Match distinctly by (name, is_featured) so Featured cards sharing CS302/CS304/CS306 NEVER collide!
        by_identity = {(w["name"], bool(w.get("is_featured"))): w for w in existing_ws}
        by_name = {w["name"]: w for w in existing_ws}

        def _ensure_ws(
            name: str,
            code: str,
            desc: str,
            icon: str,
            *,
            is_featured: bool = False,
            is_archived: bool = False,
            publisher: str | None = None,
            cover_variant: str | None = None,
            linked_workspace_id: str | None = None,
            summary_override: str | None = None,
        ) -> dict[str, Any]:
            ws = by_identity.get((name, is_featured)) or by_name.get(name)
            if ws is None and not is_featured and code == "STUDY101":
                ws = next((w for w in existing_ws if w["subject_code"] == "STUDY101" and not w.get("is_featured")), None)
            if ws is None:
                res = client.post(
                    f"{api}/workspaces",
                    json={"name": name, "subject_code": code, "description": desc, "icon": icon},
                    headers=headers,
                )
                res.raise_for_status()
                ws = res.json()
            patch_payload: dict[str, Any] = {
                "name": name,
                "subject_code": code,
                "description": desc,
                "icon": icon,
                "is_featured": is_featured,
                "is_archived": is_archived,
            }
            if publisher is not None:
                patch_payload["publisher"] = publisher
            if cover_variant is not None:
                patch_payload["cover_variant"] = cover_variant
            if linked_workspace_id is not None:
                patch_payload["linked_workspace_id"] = linked_workspace_id
            if summary_override is not None:
                patch_payload["use_custom_summary"] = True
                patch_payload["custom_summary"] = summary_override
            patched = client.patch(
                f"{api}/workspaces/{ws['id']}", json=patch_payload, headers=headers
            )
            patched.raise_for_status()
            w_out = patched.json()
            by_identity[(w_out["name"], bool(w_out.get("is_featured")))] = w_out
            by_name[w_out["name"]] = w_out
            return w_out

        # Keep Default Starter Workspace intact + enriched
        default_ws = _ensure_ws(
            "General Coursework",
            "STUDY101",
            "Default starter workspace for CampusDocs architecture, metrics, and key formulas.",
            "scroll",
        )

        # Primary 3 linked recent subject workspaces first so IDs exist for linked_workspace_id targets
        cn_ws = _ensure_ws(
            "6th Semester — Computer Networks",
            "CS302",
            "Transport layer protocols, TCP congestion control, routing algorithms, and Wireshark lab manuals.",
            "satellite",
        )
        dbms_ws = _ensure_ws(
            "DBMS & SQL Query Optimization",
            "CS304",
            "Relational algebra, BCNF normalization, B+ Tree indexing, ACID properties, and concurrency control.",
            "rocket",
        )
        os_ws = _ensure_ws(
            "(EXAM READY ANS) Operating Systems",
            "CS306",
            "CPU scheduling, Banker's deadlock avoidance, virtual memory paging, and POSIX synchronization.",
            "matrix",
        )

        # Remaining 5 Recent Workspaces matching Downloads/campusdocs mockData & Images 1/2 (all 8 icons!)
        ece4_ws = _ensure_ws(
            "ECE Semester 4",
            "EC401",
            "Analog communication systems, electromagnetic theory, microprocessors, and lab records.",
            "scroll",
            linked_workspace_id=cn_ws["id"],
        )
        viva_ws = _ensure_ws(
            "Explainer Video & Viva Prep",
            "EC701",
            "Final-year project presentation scripts, storyboard slides, and oral defense Q&A sheets.",
            "clapper",
            linked_workspace_id=cn_ws["id"],
        )
        elec_ws = _ensure_ws(
            "Digital Electronics",
            "EC302",
            "Boolean algebra, Karnaugh maps, sequential FSM synthesis, and Verilog HDL lab assignments.",
            "circuit",
            is_archived=True,
            linked_workspace_id=cn_ws["id"],
        )
        sig_ws = _ensure_ws(
            "Signals & Systems",
            "EC404",
            "Continuous & discrete LTI systems, Fourier transforms, Laplace stability, and Z-transform proofs.",
            "waveform",
            is_archived=True,
            linked_workspace_id=dbms_ws["id"],
        )
        math_ws = _ensure_ws(
            "Engineering Mathematics",
            "MA202",
            "Linear algebra eigenvalues, probability distributions, partial differential equations, and numerical methods.",
            "sigma",
            is_archived=True,
            linked_workspace_id=os_ws["id"],
        )

        # 4 Featured Workspaces matching Downloads/campusdocs mockData & Images 1/2 exact codes & publishers
        feat_cn = _ensure_ws(
            "Computer Networks & TCP/IP Reference Pack",
            "CS302",
            "Curated RFC digests, TCP Tahoe/Reno congestion proofs, and university lecture notes.",
            "scroll",
            is_featured=True,
            publisher="ECE Dept · Prof. Nair",
            cover_variant="networks",
            linked_workspace_id=cn_ws["id"],
        )
        feat_dbms = _ensure_ws(
            "DBMS Internals & Transaction Recovery",
            "CS304",
            "ARIES write-ahead logging, B+ tree concurrency protocols, and query planner cost models.",
            "matrix",
            is_featured=True,
            publisher="IEEE Computer Society",
            cover_variant="dbms",
            linked_workspace_id=dbms_ws["id"],
        )
        feat_dsp = _ensure_ws(
            "Digital Signal Processing Complete Notes",
            "EC501",
            "DFT/FFT butterfly architectures, FIR/IIR Butterworth filter design, and multirate sampling.",
            "waveform",
            is_featured=True,
            publisher="MIT OpenCourseWare",
            cover_variant="dsp",
            linked_workspace_id=cn_ws["id"],
        )
        feat_os = _ensure_ws(
            "Operating Systems Kernel & Memory Syllabus",
            "CS306",
            "Multi-level page tables, TLB shootdowns, Linux CFS scheduling, and deadlock proofs.",
            "clapper",
            is_featured=True,
            publisher="GATE CS Archive",
            cover_variant="os",
            linked_workspace_id=os_ws["id"],
        )

        legacy_filenames_to_prune = {
            "cs306_os_scheduling_deadlock.pdf",
            "cs302_tcp_congestion_notes.pdf",
            "dbms_unit2_normalization.pdf",
            "dbms_unit4_bplus_trees.pdf",
            "digital_electronics_isol_probe.pdf",
        }
        # Clean stray T3 QA artifacts from wrong workspaces without touching STUDY101 custom docs
        stray_qa_filenames = {
            "CampusDocs_Development_Roadmap_Guide.pdf",
            "CampusDocs_Project_Progress_Report.pdf",
        }

        upload_plan = [
            (default_ws, [pdfs["starter_defs"], pdfs["roadmap"], pdfs["progress"]]),
            (ece4_ws, [pdfs["ece_sem4"]]),
            (
                cn_ws,
                [
                    pdfs["unit3_tcp"],
                    pdfs["lec06_cc"],
                    pdfs["datalink"],
                    pdfs["wireshark_lab"],
                    pdfs["midterm_qbank"],
                    pdfs["scanned_notes"],
                ],
            ),
            (
                dbms_ws,
                [
                    pdfs["dbms_norm"],
                    pdfs["bplus_trees"],
                    pdfs["sql_acid"],
                    pdfs["locked_key"],
                ],
            ),
            (os_ws, [pdfs["os_deadlock"], pdfs["os_paging"], pdfs["os_sched"]]),
            (viva_ws, [pdfs["roadmap"], pdfs["progress"], pdfs["starter_defs"]]),
            (elec_ws, [pdfs["dig_elec"]]),
            (sig_ws, [pdfs["sig_sys"], pdfs["dsp_notes"]]),
            (math_ws, [pdfs["eng_math"]]),
            (feat_cn, [pdfs["unit3_tcp"], pdfs["lec06_cc"]]),
            (feat_dbms, [pdfs["dbms_norm"], pdfs["bplus_trees"], pdfs["sql_acid"]]),
            (feat_dsp, [pdfs["dsp_notes"], pdfs["sig_sys"]]),
            (feat_os, [pdfs["os_deadlock"], pdfs["os_paging"], pdfs["os_sched"]]),
        ]
        for ws_obj, pdf_list in upload_plan:
            cur_docs = client.get(f"{api}/workspaces/{ws_obj['id']}/documents", headers=headers).json()
            for d in cur_docs:
                should_prune = d["original_filename"] in legacy_filenames_to_prune or (
                    ws_obj["subject_code"] not in ("STUDY101", "EC701")
                    and d["original_filename"] in stray_qa_filenames
                )
                if should_prune:
                    client.delete(f"{api}/workspaces/{ws_obj['id']}/documents/{d['id']}", headers=headers)
            for pdf_file in pdf_list:
                doc = _upload_and_wait(
                    client,
                    api,
                    headers,
                    ws_obj["id"],
                    pdf_file,
                    replace_existing=force_refresh_docs,
                )
                summary["documents"].append(
                    {
                        "workspace": ws_obj["name"],
                        "filename": doc["original_filename"],
                        "status": doc["status"],
                        "error_code": doc.get("error_code"),
                        "pages": doc["page_count"],
                        "chunks": doc["chunk_count"],
                    }
                )

        if seed_chats:
            # Prune broken pre-fix INSUFFICIENT_EVIDENCE suggestion chats (keep explicit user OOS test chats)
            for wid_clean in (
                default_ws["id"],
                ece4_ws["id"],
                cn_ws["id"],
                dbms_ws["id"],
                os_ws["id"],
                viva_ws["id"],
                elec_ws["id"],
                sig_ws["id"],
                math_ws["id"],
            ):
                old_convs = client.get(f"{api}/workspaces/{wid_clean}/conversations", headers=headers).json()
                for oc in old_convs:
                    if oc["title"].lower().startswith("test out-of-scope"):
                        continue
                    oms = client.get(
                        f"{api}/workspaces/{wid_clean}/conversations/{oc['id']}/messages",
                        headers=headers,
                    ).json()
                    if any(m["role"] == "assistant" and m["insufficient_evidence"] for m in oms):
                        client.delete(f"{api}/workspaces/{wid_clean}/conversations/{oc['id']}", headers=headers)

            chat_plan = [
                (
                    cn_ws["id"],
                    [
                        "Walk through the step-by-step packet sequence of a TCP three-way handshake and AIMD sawtooth.",
                        "How does TCP Reno Fast Recovery differ from TCP Tahoe on 3 duplicate ACKs?",
                        "Which Wireshark display filters isolate TCP SYN handshakes, retransmissions, and specific streams?",
                        "Explain HDLC bit stuffing and CRC-32 error detection in Data Link framing.",
                    ],
                ),
                (
                    dbms_ws["id"],
                    [
                        "Compare 3NF and BCNF decomposition rules with a dependency-preserving example.",
                        "Why do relational databases prefer B+ Trees over B-Trees for range queries and fan-out?",
                        "How does strict two-phase locking prevent cascading aborts during recovery?",
                    ],
                ),
                (
                    os_ws["id"],
                    [
                        "List all four Coffman conditions required for a deadlock to occur.",
                        "Step through Banker’s safety algorithm on an allocation matrix.",
                        "Why does Belady’s anomaly occur in FIFO but never in LRU paging?",
                    ],
                ),
                (
                    ece4_ws["id"],
                    [
                        "List key formulas and definitions with exact PDF page citations.",
                    ],
                ),
                (
                    viva_ws["id"],
                    [
                        "List key formulas and definitions with exact PDF page citations.",
                    ],
                ),
                (
                    elec_ws["id"],
                    [
                        "List key formulas and definitions with exact PDF page citations.",
                    ],
                ),
                (
                    sig_ws["id"],
                    [
                        "List key formulas and definitions with exact PDF page citations.",
                    ],
                ),
                (
                    math_ws["id"],
                    [
                        "List key formulas and definitions with exact PDF page citations.",
                    ],
                ),
                (
                    default_ws["id"],
                    [
                        "List key formulas and definitions with exact PDF page citations.",
                    ],
                ),
            ]
            for wid_chat, qs in chat_plan:
                summary["chats"].extend(
                    _seed_grounded_conversation(
                        client,
                        api,
                        headers,
                        wid_chat,
                        qs,
                        force_refresh=force_refresh_chats,
                    )
                )

        summary["workspaces"] = {
            "default": default_ws["id"],
            "recent_8": [
                ece4_ws["id"],
                cn_ws["id"],
                dbms_ws["id"],
                os_ws["id"],
                viva_ws["id"],
                elec_ws["id"],
                sig_ws["id"],
                math_ws["id"],
            ],
            "featured_4": [feat_cn["id"], feat_dbms["id"], feat_dsp["id"], feat_os["id"]],
        }
    return summary


def main() -> int:
    parser = argparse.ArgumentParser(description="Seed live CampusDocs UI workspaces, PDFs, and real RAG chats.")
    parser.add_argument("--base-url", default="http://127.0.0.1:8000")
    parser.add_argument("--email", default="qa.audit+chrome@campusdocs.local")
    parser.add_argument("--password", default="TestPass123!")
    parser.add_argument("--full-name", default="Demo Student")
    parser.add_argument("--no-chats", action="store_true")
    parser.add_argument("--keep-existing-docs", action="store_true")
    parser.add_argument("--force-refresh-chats", action="store_true")
    args = parser.parse_args()

    res = seed_account(
        args.base_url,
        args.email,
        args.password,
        args.full_name,
        seed_chats=not args.no_chats,
        force_refresh_docs=not args.keep_existing_docs,
        force_refresh_chats=args.force_refresh_chats,
    )
    print(json.dumps(res, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

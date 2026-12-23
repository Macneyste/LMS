/**
 * Static content for the development seed. Lesson status letters describe
 * Ananya Sharma's progress: C = completed, I = in progress, N = not started.
 */

export interface SeedPerson {
  key: string;
  email: string;
  firstName: string;
  lastName: string;
  role: "ADMIN" | "TEACHER" | "STUDENT";
  title?: string;
  avatar?: string;
  joinedDaysAgo: number;
  specialization?: string;
}

export const PEOPLE: SeedPerson[] = [
  { key: "admin", email: "admin@learnova.edu", firstName: "Learnova", lastName: "Administrator", role: "ADMIN", avatar: "/static/avatars/admin.svg", joinedDaysAgo: 400 },
  { key: "mehta", email: "mehta@learnova.edu", firstName: "Arjun", lastName: "Mehta", role: "TEACHER", title: "Prof.", avatar: "/static/avatars/mehta.svg", joinedDaysAgo: 380, specialization: "Algorithms and Data Structures" },
  { key: "iyer", email: "iyer@learnova.edu", firstName: "Lakshmi", lastName: "Iyer", role: "TEACHER", title: "Prof.", avatar: "/static/avatars/iyer.svg", joinedDaysAgo: 370, specialization: "Database Systems" },
  { key: "verma", email: "verma@learnova.edu", firstName: "Rohan", lastName: "Verma", role: "TEACHER", title: "Prof.", avatar: "/static/avatars/verma.svg", joinedDaysAgo: 360, specialization: "Operating Systems and Architecture" },
  { key: "rao", email: "rao@learnova.edu", firstName: "Sunita", lastName: "Rao", role: "TEACHER", title: "Prof.", avatar: "/static/avatars/rao.svg", joinedDaysAgo: 350, specialization: "Computer Networks" },
  { key: "ananya", email: "ananya.sharma@learnova.edu", firstName: "Ananya", lastName: "Sharma", role: "STUDENT", avatar: "/static/avatars/ananya.svg", joinedDaysAgo: 300 },
  { key: "s01", email: "rahul.gupta@learnova.edu", firstName: "Rahul", lastName: "Gupta", role: "STUDENT", joinedDaysAgo: 52 },
  { key: "s02", email: "priya.patel@learnova.edu", firstName: "Priya", lastName: "Patel", role: "STUDENT", joinedDaysAgo: 47 },
  { key: "s03", email: "arjun.reddy@learnova.edu", firstName: "Arjun", lastName: "Reddy", role: "STUDENT", joinedDaysAgo: 41 },
  { key: "s04", email: "sneha.kulkarni@learnova.edu", firstName: "Sneha", lastName: "Kulkarni", role: "STUDENT", joinedDaysAgo: 36 },
  { key: "s05", email: "vikram.singh@learnova.edu", firstName: "Vikram", lastName: "Singh", role: "STUDENT", joinedDaysAgo: 30 },
  { key: "s06", email: "meera.joshi@learnova.edu", firstName: "Meera", lastName: "Joshi", role: "STUDENT", joinedDaysAgo: 24 },
  { key: "s07", email: "karan.malhotra@learnova.edu", firstName: "Karan", lastName: "Malhotra", role: "STUDENT", joinedDaysAgo: 19 },
  { key: "s08", email: "diya.kapoor@learnova.edu", firstName: "Diya", lastName: "Kapoor", role: "STUDENT", joinedDaysAgo: 13 },
  { key: "s09", email: "rohan.das@learnova.edu", firstName: "Rohan", lastName: "Das", role: "STUDENT", joinedDaysAgo: 8 },
  { key: "s10", email: "neha.bansal@learnova.edu", firstName: "Neha", lastName: "Bansal", role: "STUDENT", joinedDaysAgo: 4 },
  { key: "s11", email: "siddharth.menon@learnova.edu", firstName: "Siddharth", lastName: "Menon", role: "STUDENT", joinedDaysAgo: 1 },
];

export interface SeedCourse {
  code: string;
  title: string;
  teacher: string;
  color: "primary" | "info" | "success" | "warning" | "danger";
  icon: string;
  current: boolean;
  description: string;
}

export const COURSES: SeedCourse[] = [
  { code: "DS", title: "Data Structures", teacher: "mehta", color: "primary", icon: "code", current: true, description: "Arrays, linked lists, stacks, queues, trees, graphs and hashing — the building blocks of efficient programs." },
  { code: "DB", title: "Database Systems", teacher: "iyer", color: "info", icon: "database", current: true, description: "Relational modelling, SQL, normalization, indexing and transactions for reliable data storage." },
  { code: "OS", title: "Operating Systems", teacher: "verma", color: "warning", icon: "cpu", current: true, description: "Processes, threads, scheduling, synchronization, memory management and file systems." },
  { code: "CN", title: "Computer Networks", teacher: "rao", color: "success", icon: "network", current: true, description: "Layered network architecture, addressing, routing, transport protocols and the application layer." },
  { code: "CA", title: "Computer Architecture", teacher: "verma", color: "warning", icon: "circuit-board", current: false, description: "Instruction sets, datapaths, pipelining, memory hierarchy and I/O organisation." },
  { code: "DM", title: "Discrete Mathematics", teacher: "mehta", color: "danger", icon: "sigma", current: false, description: "Logic, proofs, sets, combinatorics, recurrences and graph theory for computer science." },
  { code: "SE", title: "Software Engineering", teacher: "rao", color: "success", icon: "layers", current: false, description: "Process models, requirements, design, testing and delivery of quality software." },
  { code: "WT", title: "Web Technology", teacher: "iyer", color: "info", icon: "globe", current: false, description: "HTML, CSS, JavaScript, HTTP and building interactive, accessible web applications." },
];

type L = [module: string, title: string, status: "C" | "I" | "N"];

export const LESSONS: Record<string, L[]> = {
  // 20 lessons → 15 C · 4 I · 1 N (75%)
  DS: [
    ["Foundations", "Introduction to Data Structures", "C"],
    ["Foundations", "Time & Space Complexity", "C"],
    ["Foundations", "Recursion Fundamentals", "C"],
    ["Foundations", "Arrays & Memory Layout", "C"],
    ["Foundations", "Strings & Pattern Matching", "C"],
    ["Linear Structures", "Arrays & Linked List", "I"],
    ["Linear Structures", "Doubly & Circular Lists", "C"],
    ["Linear Structures", "Stacks", "C"],
    ["Linear Structures", "Queues & Deques", "C"],
    ["Linear Structures", "Practice: Linear Structures", "C"],
    ["Trees", "Binary Trees", "C"],
    ["Trees", "Binary Search Trees", "C"],
    ["Trees", "AVL Trees", "C"],
    ["Trees", "Heaps & Priority Queues", "I"],
    ["Trees", "Tries", "I"],
    ["Graphs & Hashing", "Graph Representations", "C"],
    ["Graphs & Hashing", "BFS & DFS", "C"],
    ["Graphs & Hashing", "Shortest Paths", "I"],
    ["Graphs & Hashing", "Hash Tables", "C"],
    ["Graphs & Hashing", "Final Revision", "N"],
  ],
  // 15 lessons → 9 C · 4 I · 2 N (60%)
  DB: [
    ["Relational Foundations", "Introduction to Databases", "C"],
    ["Relational Foundations", "The Relational Model", "C"],
    ["Relational Foundations", "ER Modelling", "C"],
    ["Relational Foundations", "Relational Algebra", "C"],
    ["Relational Foundations", "SQL Basics", "C"],
    ["Database Design", "Advanced SQL Queries", "C"],
    ["Database Design", "Functional Dependencies", "C"],
    ["Database Design", "Normalization", "I"],
    ["Database Design", "Indexing & B+ Trees", "C"],
    ["Database Design", "Views & Stored Procedures", "I"],
    ["Transactions", "Transactions & ACID", "C"],
    ["Transactions", "Concurrency Control", "I"],
    ["Transactions", "Recovery Systems", "I"],
    ["Transactions", "Query Optimization", "N"],
    ["Transactions", "NoSQL Overview", "N"],
  ],
  // 20 lessons → 8 C · 9 I · 3 N (40%)
  OS: [
    ["Introduction", "What Is an Operating System?", "C"],
    ["Introduction", "System Calls", "C"],
    ["Introduction", "Processes", "C"],
    ["Introduction", "Threads", "C"],
    ["Introduction", "CPU Scheduling", "C"],
    ["Synchronization", "Race Conditions", "C"],
    ["Synchronization", "Semaphores & Mutexes", "C"],
    ["Synchronization", "Deadlocks", "C"],
    ["Synchronization", "Classic Synchronization Problems", "I"],
    ["Synchronization", "Monitors", "I"],
    ["Memory Management", "Memory Allocation", "I"],
    ["Memory Management", "Paging", "I"],
    ["Memory Management", "Segmentation", "I"],
    ["Memory Management", "Virtual Memory", "I"],
    ["Memory Management", "Page Replacement", "I"],
    ["Storage & Protection", "File Systems", "I"],
    ["Storage & Protection", "Disk Scheduling", "N"],
    ["Storage & Protection", "I/O Systems", "N"],
    ["Storage & Protection", "Security & Protection", "N"],
    ["Storage & Protection", "Case Study: Linux", "I"],
  ],
  // 15 lessons → 3 C · 8 I · 4 N (20%)
  CN: [
    ["Network Basics", "Introduction to Networks", "C"],
    ["Network Basics", "OSI & TCP/IP Models", "C"],
    ["Network Basics", "Physical Layer", "C"],
    ["Network Basics", "Data Link Layer", "I"],
    ["Network Basics", "Error Detection & Correction", "I"],
    ["Network & Transport", "IP Addressing", "I"],
    ["Network & Transport", "Subnetting", "I"],
    ["Network & Transport", "Routing Algorithms", "I"],
    ["Network & Transport", "TCP & UDP", "I"],
    ["Network & Transport", "Congestion Control", "I"],
    ["Application Layer", "DNS", "I"],
    ["Application Layer", "HTTP & the Web", "N"],
    ["Application Layer", "Email Protocols", "N"],
    ["Application Layer", "Network Security Basics", "N"],
    ["Application Layer", "Lab: Packet Analysis", "N"],
  ],
  CA: [
    ["Foundations", "Computer Organisation Overview", "C"],
    ["Foundations", "Number Representation", "C"],
    ["Foundations", "Instruction Set Architecture", "C"],
    ["Foundations", "Addressing Modes", "C"],
    ["Foundations", "Assembly Programming", "C"],
    ["Processor Design", "Datapath & Control", "C"],
    ["Processor Design", "Pipelining", "C"],
    ["Processor Design", "Pipeline Hazards", "C"],
    ["Processor Design", "Branch Prediction", "C"],
    ["Processor Design", "Superscalar Processors", "C"],
    ["Memory & I/O", "Cache Memory", "C"],
    ["Memory & I/O", "Virtual Memory Hardware", "C"],
    ["Memory & I/O", "I/O Organisation", "C"],
    ["Memory & I/O", "Final Review", "C"],
  ],
  DM: [
    ["Logic & Proofs", "Propositional Logic", "C"],
    ["Logic & Proofs", "Predicate Logic", "C"],
    ["Logic & Proofs", "Proof Techniques", "C"],
    ["Logic & Proofs", "Mathematical Induction", "C"],
    ["Logic & Proofs", "Sets & Functions", "C"],
    ["Counting", "Relations", "C"],
    ["Counting", "Counting Principles", "C"],
    ["Counting", "Permutations & Combinations", "C"],
    ["Counting", "Recurrence Relations", "C"],
    ["Counting", "Number Theory", "C"],
    ["Graphs", "Graph Theory Basics", "C"],
    ["Graphs", "Trees & Spanning Trees", "C"],
    ["Graphs", "Boolean Algebra", "C"],
    ["Graphs", "Final Review", "C"],
  ],
  SE: [
    ["Process", "Software Process Models", "C"],
    ["Process", "Agile & Scrum", "C"],
    ["Process", "Requirements Engineering", "C"],
    ["Process", "UML Modelling", "C"],
    ["Process", "Software Architecture", "C"],
    ["Construction", "Design Patterns", "C"],
    ["Construction", "Version Control", "C"],
    ["Construction", "Software Testing", "C"],
    ["Construction", "Test Automation", "C"],
    ["Delivery", "DevOps Basics", "C"],
    ["Delivery", "Project Management", "C"],
    ["Delivery", "Maintenance & Evolution", "C"],
    ["Delivery", "Capstone Review", "C"],
  ],
  WT: [
    ["The Web Platform", "How the Web Works", "C"],
    ["The Web Platform", "Semantic HTML", "C"],
    ["The Web Platform", "CSS Fundamentals", "C"],
    ["The Web Platform", "Responsive Layouts", "C"],
    ["The Web Platform", "Accessibility Basics", "C"],
    ["JavaScript", "JavaScript Essentials", "C"],
    ["JavaScript", "The DOM", "C"],
    ["JavaScript", "Events & Forms", "C"],
    ["JavaScript", "Fetch & APIs", "C"],
    ["JavaScript", "Asynchronous JavaScript", "C"],
    ["Building Apps", "Client-side Routing", "C"],
    ["Building Apps", "Web Security Basics", "C"],
    ["Building Apps", "Performance", "C"],
    ["Building Apps", "Final Project", "C"],
  ],
};

/** Ananya's published marks (out of 100), five pieces per course, oldest first. */
export const GRADED: Record<string, [title: string, marks: number][]> = {
  DS: [["Complexity Analysis Worksheet", 88], ["Recursion Problem Set", 90], ["Linked List Implementation", 92], ["Stack & Queue Lab", 100], ["Tree Traversal Quiz", 90]],
  DB: [["ER Diagram Design", 72], ["SQL Query Practice", 80], ["Relational Algebra Exercises", 84], ["Indexing Report", 82], ["Functional Dependencies Quiz", 87]],
  OS: [["Process Scheduling Simulation", 84], ["Threads Lab", 88], ["Synchronization Problems", 90], ["Deadlock Detection", 89], ["CPU Scheduling Quiz", 89]],
  CN: [["Network Topologies Report", 68], ["OSI Model Quiz", 74], ["Physical Layer Lab", 78], ["Error Detection Exercises", 76], ["Framing Protocols Quiz", 74]],
  CA: [["Number Systems Worksheet", 85], ["ISA Design Exercise", 90], ["Pipelining Lab", 92], ["Cache Simulation", 88], ["Architecture Final Project", 90]],
  DM: [["Logic Problem Set", 88], ["Proofs Assignment", 92], ["Combinatorics Quiz", 90], ["Recurrences Worksheet", 91], ["Graph Theory Exam", 89]],
  SE: [["Process Models Essay", 86], ["Requirements Specification", 88], ["UML Diagrams", 85], ["Test Plan", 89], ["Capstone Presentation", 87]],
  WT: [["Semantic HTML Page", 84], ["Responsive Layout Lab", 88], ["JavaScript Exercises", 86], ["API Integration Lab", 90], ["Final Web Project", 87]],
};

export interface OpenAssignment {
  key: string;
  code: string;
  title: string;
  dueInDays: number;
  priority: "LOW" | "MEDIUM" | "HIGH";
  progress: number;
  submitted: boolean;
  description: string;
}

export const OPEN_ASSIGNMENTS: OpenAssignment[] = [
  { key: "dsa3", code: "DS", title: "DSA Module 3", dueInDays: 2, priority: "HIGH", progress: 82, submitted: false, description: "Implement a singly linked list with insert, delete, search and reverse. Include a short complexity analysis for each operation." },
  { key: "dbnorm", code: "DB", title: "Database Normalization", dueInDays: 4, priority: "MEDIUM", progress: 60, submitted: false, description: "Normalize the supplied library schema up to BCNF. Show each functional dependency and the decomposition steps." },
  { key: "oscase", code: "OS", title: "OS Case Study", dueInDays: 8, priority: "HIGH", progress: 40, submitted: false, description: "Write a case study comparing the process schedulers of Linux and Windows. Discuss fairness, latency and throughput." },
  { key: "cnlab", code: "CN", title: "CN Lab Report", dueInDays: 11, priority: "LOW", progress: 20, submitted: false, description: "Capture traffic with a packet analyser and report on the TCP three-way handshake and DNS lookups you observe." },
  { key: "dbtxn", code: "DB", title: "Transactions Worksheet", dueInDays: 1, priority: "MEDIUM", progress: 100, submitted: true, description: "Answer the worksheet questions on ACID properties, schedules and serializability." },
];

export const ACHIEVEMENTS: { key: string; title: string; description: string; icon: string; color: string; criteria: string; threshold: number }[] = [
  { key: "study-streak", title: "Study Streak", description: "10 days in a row", icon: "flame", color: "#FFB65C", criteria: "STREAK_DAYS", threshold: 10 },
  { key: "early-bird", title: "Early Bird", description: "Attend 10 classes before 9 AM", icon: "sunrise", color: "#6496F5", criteria: "EARLY_CLASSES", threshold: 10 },
  { key: "assignment-pro", title: "Assignment Pro", description: "Submit 5 assignments early", icon: "clipboard-check", color: "#6C5CE7", criteria: "EARLY_SUBMISSIONS", threshold: 5 },
  { key: "perfect-attendance", title: "Perfect Attendance", description: "Attend 20 classes", icon: "calendar-check", color: "#65C69A", criteria: "CLASSES_ATTENDED", threshold: 20 },
  { key: "first-steps", title: "First Steps", description: "Complete your first lesson", icon: "footprints", color: "#6496F5", criteria: "LESSONS_COMPLETED", threshold: 1 },
  { key: "fast-learner", title: "Fast Learner", description: "Complete 25 lessons", icon: "zap", color: "#FFB65C", criteria: "LESSONS_COMPLETED", threshold: 25 },
  { key: "knowledge-seeker", title: "Knowledge Seeker", description: "Complete 50 lessons", icon: "book-open", color: "#6C5CE7", criteria: "LESSONS_COMPLETED", threshold: 50 },
  { key: "scholar", title: "Scholar", description: "Complete 100 lessons", icon: "graduation-cap", color: "#5146E5", criteria: "LESSONS_COMPLETED", threshold: 100 },
  { key: "course-finisher", title: "Course Finisher", description: "Complete your first course", icon: "trophy", color: "#65C69A", criteria: "COURSES_COMPLETED", threshold: 1 },
  { key: "course-master", title: "Course Master", description: "Complete 5 courses", icon: "crown", color: "#FFB65C", criteria: "COURSES_COMPLETED", threshold: 5 },
  { key: "goal-getter", title: "Goal Getter", description: "Complete 5 study goals", icon: "target", color: "#F16B7C", criteria: "GOALS_COMPLETED", threshold: 5 },
  { key: "goal-crusher", title: "Goal Crusher", description: "Complete 10 study goals", icon: "rocket", color: "#6C5CE7", criteria: "GOALS_COMPLETED", threshold: 10 },
  { key: "top-scorer", title: "Top Scorer", description: "Score full marks on an assignment", icon: "star", color: "#FFB65C", criteria: "PERFECT_SCORES", threshold: 1 },
  { key: "high-achiever", title: "High Achiever", description: "Keep an 85% grade average", icon: "medal", color: "#6496F5", criteria: "GRADE_AVERAGE", threshold: 85 },
  { key: "honor-roll", title: "Honor Roll", description: "Keep a 95% grade average", icon: "award", color: "#5146E5", criteria: "GRADE_AVERAGE", threshold: 95 },
  { key: "streak-legend", title: "Streak Legend", description: "30 days in a row", icon: "infinity", color: "#F16B7C", criteria: "STREAK_DAYS", threshold: 30 },
  { key: "unstoppable", title: "Unstoppable", description: "Attend 50 classes", icon: "calendar-days", color: "#65C69A", criteria: "CLASSES_ATTENDED", threshold: 50 },
  { key: "planner-pro", title: "Planner Pro", description: "Complete 10 study sessions", icon: "list-checks", color: "#6C5CE7", criteria: "STUDY_PLANS_COMPLETED", threshold: 10 },
  { key: "team-player", title: "Team Player", description: "Send 25 messages", icon: "message-circle", color: "#6496F5", criteria: "MESSAGES_SENT", threshold: 25 },
  { key: "assignment-master", title: "Assignment Master", description: "Submit 50 assignments", icon: "file-check", color: "#F16B7C", criteria: "SUBMISSIONS", threshold: 50 },
];

/** Days ago each of Ananya's badges was earned (most recent first on the badges screen). */
export const BADGE_AGE_DAYS: Record<string, number> = {
  "study-streak": 1,
  "early-bird": 3,
  "assignment-pro": 6,
  "perfect-attendance": 9,
  "planner-pro": 12,
  "high-achiever": 18,
  "top-scorer": 24,
  "knowledge-seeker": 30,
  "goal-getter": 60,
  "course-finisher": 70,
  "fast-learner": 110,
  "first-steps": 140,
};

export const SAMPLE_VIDEO = "https://interactive-examples.mdn.mozilla.net/media/cc0-videos/flower.mp4";

const path = require('path');
const fs = require('fs');
const { db } = require('./db');
const { hashPassword } = require('./auth');
const { generateAcademicPdf } = require('./pdfGenerator');

const UPLOADS_DIR = path.join(__dirname, '..', 'uploads');

const DEPARTMENTS = [
  { code: 'CSE', name: 'Computer Science & Engineering', description: 'Core computing, algorithms, databases, OS, networks, and software engineering.' },
  { code: 'AIML', name: 'Artificial Intelligence & Machine Learning', description: 'Machine learning, deep learning, NLP, data science, and intelligent systems.' },
  { code: 'IT', name: 'Information Technology', description: 'Enterprise software, web technologies, cloud infrastructure, and cybersecurity.' },
  { code: 'ECE', name: 'Electronics & Communication Engineering', description: 'VLSI, embedded systems, digital signal processing, and communication networks.' },
  { code: 'ME', name: 'Mechanical Engineering', description: 'Thermodynamics, fluid mechanics, CAD/CAM, and manufacturing systems.' },
  { code: 'CE', name: 'Civil Engineering', description: 'Structural engineering, geotechnical analysis, surveying, and transportation.' }
];

const SUBJECTS = [
  // CSE Semesters 1-8
  { dept: 'CSE', sem: 1, code: 'BT-101', name: 'Engineering Chemistry' },
  { dept: 'CSE', sem: 1, code: 'BT-102', name: 'Mathematics - I' },
  { dept: 'CSE', sem: 1, code: 'BT-105', name: 'Engineering Graphics' },
  { dept: 'CSE', sem: 2, code: 'BT-201', name: 'Engineering Physics' },
  { dept: 'CSE', sem: 2, code: 'BT-202', name: 'Mathematics - II' },
  { dept: 'CSE', sem: 2, code: 'BT-205', name: 'Basic Computer Engineering' },
  { dept: 'CSE', sem: 3, code: 'CS-302', name: 'Discrete Structure' },
  { dept: 'CSE', sem: 3, code: 'CS-303', name: 'Data Structures' },
  { dept: 'CSE', sem: 3, code: 'CS-304', name: 'Digital Systems' },
  { dept: 'CSE', sem: 3, code: 'CS-305', name: 'Object Oriented Programming & Methodology' },
  { dept: 'CSE', sem: 4, code: 'CS-402', name: 'Analysis & Design of Algorithms' },
  { dept: 'CSE', sem: 4, code: 'CS-403', name: 'Software Engineering' },
  { dept: 'CSE', sem: 4, code: 'CS-404', name: 'Computer Organization & Architecture' },
  { dept: 'CSE', sem: 4, code: 'CS-405', name: 'Operating Systems' },
  { dept: 'CSE', sem: 5, code: 'CS-501', name: 'Theory of Computation' },
  { dept: 'CSE', sem: 5, code: 'CS-502', name: 'Database Management Systems' },
  { dept: 'CSE', sem: 5, code: 'CS-503', name: 'Data Analytics & Web Technologies' },
  { dept: 'CSE', sem: 5, code: 'CS-504', name: 'Internet & Web Technology' },
  { dept: 'CSE', sem: 6, code: 'CS-601', name: 'Machine Learning' },
  { dept: 'CSE', sem: 6, code: 'CS-602', name: 'Computer Networks' },
  { dept: 'CSE', sem: 6, code: 'CS-603', name: 'Compiler Design' },
  { dept: 'CSE', sem: 7, code: 'CS-701', name: 'Software Architectures' },
  { dept: 'CSE', sem: 7, code: 'CS-702', name: 'Cloud Computing & Big Data' },
  { dept: 'CSE', sem: 8, code: 'CS-801', name: 'Internet of Things' },

  // AIML
  { dept: 'AIML', sem: 3, code: 'AL-303', name: 'Data Structures & Algorithms' },
  { dept: 'AIML', sem: 4, code: 'AL-402', name: 'Probability & Statistics for AI' },
  { dept: 'AIML', sem: 5, code: 'AL-501', name: 'Artificial Intelligence' },
  { dept: 'AIML', sem: 6, code: 'AL-601', name: 'Deep Learning & Neural Networks' },

  // IT
  { dept: 'IT', sem: 3, code: 'IT-303', name: 'Data Structures' },
  { dept: 'IT', sem: 5, code: 'IT-502', name: 'Database Management Systems' },
  { dept: 'IT', sem: 6, code: 'IT-601', name: 'Information Security' },

  // ECE
  { dept: 'ECE', sem: 3, code: 'EC-302', name: 'Electronic Devices' },
  { dept: 'ECE', sem: 5, code: 'EC-501', name: 'Microprocessors & Microcontrollers' },

  // ME & CE
  { dept: 'ME', sem: 3, code: 'ME-302', name: 'Thermodynamics' },
  { dept: 'CE', sem: 3, code: 'CE-302', name: 'Strength of Materials' }
];

const SAMPLE_MATERIALS = [
  {
    dept: 'CSE', sem: 5, subCode: 'CS-502',
    title: 'DBMS Complete Unit 1-3 Lecture Notes (ER Model, Relational Algebra & Normalization)',
    type: 'Notes', unit: 'Unit 1 - 3', downloads: 142,
    description: 'Comprehensive handwritten-style typed lecture notes covering ER diagrams, relational algebra, SQL queries, functional dependencies, 1NF to BCNF normalization, and transaction ACID properties.',
    sections: [
      {
        heading: '1. Database Architecture & ER Modeling',
        items: [
          'Three-schema architecture: External (View), Conceptual (Logical), and Internal (Physical) levels for data independence.',
          'Entity types (strong vs weak), attributes (simple, composite, derived, multivalued), and cardinality constraints (1:1, 1:N, M:N).',
          'Converting ER diagrams to relational tables while preserving primary and foreign key referential integrity.'
        ]
      },
      {
        heading: '2. Normalization & Functional Dependencies',
        items: [
          '1NF: Atomic attribute values; no repeating groups.',
          '2NF: In 1NF and every non-prime attribute is fully functionally dependent on the candidate key.',
          '3NF: No transitive dependencies of non-prime attributes on candidate keys.',
          'BCNF: For every non-trivial FD X -> Y, X must be a superkey.'
        ]
      },
      {
        heading: '3. Transactions & Concurrency Control',
        items: [
          'ACID properties: Atomicity, Consistency, Isolation, Durability.',
          'Conflict serializability tested via precedence graphs and Two-Phase Locking (2PL) protocol.'
        ]
      }
    ]
  },
  {
    dept: 'CSE', sem: 5, subCode: 'CS-502',
    title: 'DBMS Previous Year Question Papers (2022 - 2025 Solved)',
    type: 'PYQ', unit: 'All Units', downloads: 215,
    description: 'Compiled RGPV B.Tech CSE 5th Sem DBMS end-semester question papers with marking scheme and key SQL query solutions.',
    sections: [
      {
        heading: 'RGPV End-Semester Exam Questions (Set A)',
        items: [
          'Q1. Explain Three-Schema Architecture of DBMS and distinguish between logical and physical data independence. (7 Marks)',
          'Q2. Draw an ER Diagram for a College Library Management System showing entities, weak entities, and cardinality ratios. (7 Marks)',
          'Q3. Given R(A, B, C, D, E) with FDs {A->BC, CD->E, B->D, E->A}, find all candidate keys and check BCNF decomposition. (14 Marks)',
          'Q4. Explain B+ Tree indexing with an insertion example and compare it with static hashing. (7 Marks)'
        ]
      },
      {
        heading: 'Important SQL Query Practice',
        items: [
          'Find the 2nd highest salary from Employee table using correlated subquery and DENSE_RANK().',
          'Write SQL triggers and views for maintaining student attendance summaries.'
        ]
      }
    ]
  },
  {
    dept: 'CSE', sem: 5, subCode: 'CS-501',
    title: 'Theory of Computation - DFA, NFA, CFG & Turing Machines Notes',
    type: 'Notes', unit: 'Unit 1 - 5', downloads: 98,
    description: 'Step-by-step formal proofs and solved conversion problems for Finite Automata, Regular Expressions, Pumping Lemma, Pushdown Automata, and Turing Machines.',
    sections: [
      {
        heading: '1. Finite Automata & Regular Languages',
        items: [
          'Deterministic Finite Automaton (DFA): 5-tuple (Q, Sigma, delta, q0, F) with unique transition per input symbol.',
          'Subset construction method for NFA to DFA conversion and Myhill-Nerode state minimization.',
          'Pumping Lemma for Regular Languages: used to prove languages like {a^n b^n | n >= 0} are non-regular.'
        ]
      },
      {
        heading: '2. Context-Free Grammars & Pushdown Automata',
        items: [
          'Chomsky Normal Form (CNF) and Greibach Normal Form (GNF) simplification steps.',
          'PDA accepts Context-Free Languages using a LIFO stack; deterministic PDA is strictly less powerful than NPDA.'
        ]
      },
      {
        heading: '3. Turing Machines & Decidability',
        items: [
          'Church-Turing Thesis, Universal Turing Machine, and the Halting Problem undecidability proof via diagonalization.'
        ]
      }
    ]
  },
  {
    dept: 'CSE', sem: 5, subCode: 'CS-504',
    title: 'Internet & Web Technology - Assignment 1 (HTML5, CSS3, Node.js & REST APIs)',
    type: 'Assignment', unit: 'Unit 1 & 2', downloads: 76,
    description: 'Graded lab and theory assignment covering semantic HTML5, responsive Flexbox/Grid layouts, Express.js routing, and RESTful JSON APIs.',
    sections: [
      {
        heading: 'Assignment Tasks (Submission Guidelines)',
        items: [
          'Part A: Design a responsive academic portal layout using HTML5 semantic elements (<header>, <nav>, <main>, <section>) and CSS Grid.',
          'Part B: Implement client-side form validation and dynamic DOM filtering using vanilla JavaScript Fetch API.',
          'Part C: Build an Express.js REST API with GET, POST, PUT, and DELETE endpoints connected to a relational database.'
        ]
      }
    ]
  },
  {
    dept: 'CSE', sem: 5, subCode: 'CS-503',
    title: 'Data Analytics & Web Technologies - Mid-Sem Important Questions Bank',
    type: 'Important Questions', unit: 'Unit 1 - 4', downloads: 119,
    description: 'Curated list of high-frequency exam questions covering data wrangling, hypothesis testing, regression, and modern web architecture.',
    sections: [
      {
        heading: 'High-Priority Exam Questions',
        items: [
          '1. Differentiate between descriptive, diagnostic, predictive, and prescriptive analytics with real-world examples.',
          '2. Explain MapReduce execution pipeline with WordCount diagram.',
          '3. Compare Linear Regression vs Logistic Regression with loss functions.',
          '4. Describe REST architectural constraints and status code categories (2xx, 4xx, 5xx).'
        ]
      }
    ]
  },
  {
    dept: 'CSE', sem: 3, subCode: 'CS-303',
    title: 'Data Structures - Trees, Graphs, Sorting & Hashing Master Notes',
    type: 'Notes', unit: 'Unit 1 - 5', downloads: 184,
    description: 'Complete DSA study guide with C/C++ pseudocode, time & space complexity tables, AVL rotations, BFS/DFS, Dijkstra, and Quick/Merge Sort.',
    sections: [
      {
        heading: '1. Linear Data Structures',
        items: [
          'Arrays, Linked Lists (Singly, Doubly, Circular), Stacks (infix-to-postfix conversion), and Circular Queues.',
          'Time complexities: Array random access O(1); Linked list insertion at head O(1).'
        ]
      },
      {
        heading: '2. Trees & Graphs',
        items: [
          'Binary Search Trees, AVL Tree LL/RR/LR/RL rotations, B-Trees, and Heap Sort O(n log n).',
          'Graph traversals: BFS (Queue, shortest unweighted path) and DFS (Stack/Recursion, topological sort).',
          'Minimum Spanning Tree algorithms: Kruskal (Union-Find) and Prim (Priority Queue).'
        ]
      }
    ]
  },
  {
    dept: 'CSE', sem: 3, subCode: 'CS-303',
    title: 'Data Structures Lab Manual (12 Core C/C++ Experiments)',
    type: 'Lab Manual', unit: 'Lab Experiments', downloads: 130,
    description: 'Complete lab manual with problem statements, algorithms, sample input/output, and viva questions for CS-303.',
    sections: [
      {
        heading: 'List of Lab Experiments',
        items: [
          'Exp 1: Array operations and Binary Search implementation.',
          'Exp 2: Stack operations and Infix to Postfix expression evaluation.',
          'Exp 3: Singly & Doubly Linked List insertion, deletion, and reversal.',
          'Exp 4: Binary Search Tree traversals (Inorder, Preorder, Postorder) and Graph BFS/DFS.'
        ]
      }
    ]
  },
  {
    dept: 'CSE', sem: 3, subCode: 'CS-305',
    title: 'OOPM (Object Oriented Programming) Important Questions & Viva Guide',
    type: 'Important Questions', unit: 'All Units', downloads: 94,
    description: 'Core OOP concepts in Java/C++: encapsulation, inheritance, polymorphism, virtual functions, exception handling, and multithreading.',
    sections: [
      {
        heading: 'Key Conceptual Questions',
        items: [
          'Compare compile-time polymorphism (function/operator overloading) vs runtime polymorphism (virtual functions / method overriding).',
          'Explain Diamond Problem in multiple inheritance and how virtual base classes / interfaces resolve it.',
          'Write short notes on Exception Handling (try-catch-finally) and Thread synchronization.'
        ]
      }
    ]
  },
  {
    dept: 'CSE', sem: 4, subCode: 'CS-402',
    title: 'ADA (Analysis & Design of Algorithms) - Dynamic Programming & Greedy Notes',
    type: 'Notes', unit: 'Unit 2 & 3', downloads: 158,
    description: 'Asymptotic notation, Master Theorem, Greedy algorithms (Huffman, Fractional Knapsack), Dynamic Programming (0/1 Knapsack, LCS, Floyd-Warshall), and Backtracking.',
    sections: [
      {
        heading: 'Algorithmic Paradigms Summary',
        items: [
          'Divide & Conquer: Merge Sort T(n) = 2T(n/2) + O(n) -> O(n log n) via Master Theorem.',
          'Greedy Choice Property: Huffman coding for optimal prefix codes and Activity Selection.',
          'Dynamic Programming: Overlapping subproblems & optimal substructure (Matrix Chain Multiplication, LCS, 0/1 Knapsack).',
          'NP-Completeness: Classes P, NP, NP-Hard, and NP-Complete with Cook-Levin theorem overview.'
        ]
      }
    ]
  },
  {
    dept: 'CSE', sem: 4, subCode: 'CS-405',
    title: 'Operating Systems - CPU Scheduling, Deadlocks & Virtual Memory PYQ',
    type: 'PYQ', unit: 'All Units', downloads: 167,
    description: 'Previous year university exam papers for Operating Systems with Gantt chart numericals for SJF, Round Robin, Banker Algorithm, and Page Replacement.',
    sections: [
      {
        heading: 'Frequently Asked Numericals & Theory',
        items: [
          'Q1. Compute Average Waiting Time and Turnaround Time using FCFS, SRTF, and Round Robin (Quantum = 2ms).',
          'Q2. Check safe sequence using Banker Algorithm for 5 processes and 3 resource types.',
          'Q3. Calculate page faults for reference string 7,0,1,2,0,3,0,4,2,3 using FIFO, LRU, and Optimal replacement.',
          'Q4. Explain Producer-Consumer problem synchronization using Semaphores.'
        ]
      }
    ]
  },
  {
    dept: 'CSE', sem: 6, subCode: 'CS-601',
    title: 'Machine Learning - Supervised, Unsupervised & SVM Study Notes',
    type: 'Notes', unit: 'Unit 1 - 4', downloads: 112,
    description: 'Gradient descent, bias-variance tradeoff, Decision Trees (ID3/Gini), Support Vector Machines, K-Means Clustering, PCA, and evaluation metrics.',
    sections: [
      {
        heading: 'Core Machine Learning Foundations',
        items: [
          'Bias-Variance Tradeoff: High bias leads to underfitting; high variance leads to overfitting (mitigated by L1/L2 regularization and cross-validation).',
          'Decision Trees: Information Gain = Entropy(Parent) - Weighted Avg Entropy(Children).',
          'Evaluation Metrics: Precision, Recall, F1-Score, ROC-AUC for imbalanced classification.'
        ]
      }
    ]
  },
  {
    dept: 'CSE', sem: 6, subCode: 'CS-602',
    title: 'Computer Networks - OSI, TCP/IP, Subnetting & Routing Assignment',
    type: 'Assignment', unit: 'Unit 2 & 3', downloads: 89,
    description: 'Practical networking assignment on IPv4 CIDR subnetting, Sliding Window protocols, Distance Vector vs Link State routing, and TCP congestion control.',
    sections: [
      {
        heading: 'Networking Problem Set',
        items: [
          '1. Divide 192.168.10.0/24 into 4 equal subnets; list network ID, broadcast address, and usable host range.',
          '2. Compare Go-Back-N and Selective Repeat ARQ protocols with efficiency formulas.',
          '3. Explain TCP 3-way handshake and Slow Start / AIMD congestion control.'
        ]
      }
    ]
  },
  {
    dept: 'CSE', sem: 7, subCode: 'CS-702',
    title: 'Cloud Computing & Big Data - Virtualization, MapReduce & Docker Notes',
    type: 'Notes', unit: 'Unit 1 - 3', downloads: 64,
    description: 'IaaS/PaaS/SaaS service models, Type-1 vs Type-2 hypervisors, containerization, HDFS architecture, and Spark RDD basics.',
    sections: [
      {
        heading: 'Cloud & Distributed Systems Overview',
        items: [
          'NIST Cloud Characteristics: On-demand self-service, broad network access, resource pooling, rapid elasticity, measured service.',
          'Virtualization vs Containerization: VMs virtualize hardware via hypervisor; containers share host OS kernel with isolated namespaces.'
        ]
      }
    ]
  },
  {
    dept: 'CSE', sem: 1, subCode: 'BT-102',
    title: 'Mathematics - I (Calculus, Matrices & Differential Equations) PYQ',
    type: 'PYQ', unit: 'All Units', downloads: 105,
    description: 'First semester Engineering Mathematics question bank covering Rolle Theorem, Taylor series, Eigenvalues, Cayley-Hamilton theorem, and ODEs.',
    sections: [
      {
        heading: 'Sample Exam Problems',
        items: [
          '1. Verify Cayley-Hamilton theorem for a 3x3 matrix and compute its inverse.',
          '2. Expand sin(x) and e^x using Maclaurin series and evaluate limits via L-Hospital rule.',
          '3. Solve second-order linear differential equations with constant coefficients.'
        ]
      }
    ]
  },
  {
    dept: 'AIML', sem: 5, subCode: 'AL-501',
    title: 'Artificial Intelligence - Search Algorithms, A* & Knowledge Representation',
    type: 'Notes', unit: 'Unit 1 - 3', downloads: 72,
    description: 'Uninformed vs informed search, A* admissibility, Minimax with Alpha-Beta pruning, Propositional & First-Order Logic.',
    sections: [
      {
        heading: 'Heuristic Search & Game Playing',
        items: [
          'A* Search uses f(n) = g(n) + h(n); guaranteed optimal when heuristic h(n) is admissible (never overestimates).',
          'Alpha-Beta Pruning reduces Minimax search space without changing the optimal decision.'
        ]
      }
    ]
  }
];

function seedDatabaseIfEmpty({ force = false } = {}) {
  fs.mkdirSync(UPLOADS_DIR, { recursive: true });

  const existingDepts = db.prepare('SELECT COUNT(*) AS cnt FROM departments').get().cnt;
  if (existingDepts > 0 && !force) {
    return { seeded: false, message: 'Database already contains data.' };
  }

  if (force) {
    db.exec('DELETE FROM bookmarks; DELETE FROM materials; DELETE FROM subjects; DELETE FROM departments; DELETE FROM users;');
  }

  // 1. Seed Users
  const insertUser = db.prepare(`
    INSERT OR IGNORE INTO users (name, email, enrollment_no, department_code, semester, role, password_hash)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);

  insertUser.run(
    'Prof. Academic Admin',
    'admin@bist.edu.in',
    'FAC-CSE-001',
    'CSE',
    5,
    'admin',
    hashPassword('admin123')
  );
  insertUser.run(
    'Manas Pandey',
    'manas@bist.edu.in',
    '0112CS241001',
    'CSE',
    5,
    'student',
    hashPassword('student123')
  );
  insertUser.run(
    'Kanishq Meena',
    'kanishq@bist.edu.in',
    '0112CS241002',
    'CSE',
    5,
    'student',
    hashPassword('student123')
  );
  insertUser.run(
    'Palak Singh',
    'palak@bist.edu.in',
    '0112CS241003',
    'CSE',
    5,
    'student',
    hashPassword('student123')
  );
  insertUser.run(
    'Madhuri Pawar',
    'madhuri@bist.edu.in',
    '0112CS241004',
    'CSE',
    5,
    'student',
    hashPassword('student123')
  );

  const adminUser = db.prepare('SELECT id FROM users WHERE email = ?').get('admin@bist.edu.in');
  const studentUser = db.prepare('SELECT id FROM users WHERE email = ?').get('manas@bist.edu.in');

  // 2. Seed Departments
  const insertDept = db.prepare('INSERT OR IGNORE INTO departments (code, name, description) VALUES (?, ?, ?)');
  for (const d of DEPARTMENTS) {
    insertDept.run(d.code, d.name, d.description);
  }

  // 3. Seed Subjects
  const insertSub = db.prepare('INSERT OR IGNORE INTO subjects (department_code, semester, code, name) VALUES (?, ?, ?, ?)');
  for (const s of SUBJECTS) {
    insertSub.run(s.dept, s.sem, s.code, s.name);
  }

  // 4. Seed Materials with real generated PDF files
  const findSub = db.prepare('SELECT id, name FROM subjects WHERE department_code = ? AND semester = ? AND code = ?');
  const insertMat = db.prepare(`
    INSERT INTO materials (
      title, description, department_code, semester, subject_id, material_type,
      unit, file_name, original_name, file_size, mime_type, uploaded_by, downloads
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  let createdCount = 0;
  for (let idx = 0; idx < SAMPLE_MATERIALS.length; idx++) {
    const m = SAMPLE_MATERIALS[idx];
    const subject = findSub.get(m.dept, m.sem, m.subCode);
    if (!subject) continue;

    const safeSlug = `${m.subCode}_${m.type.replace(/\s+/g, '_')}_${idx + 1}.pdf`.toLowerCase();
    const pdfPath = path.join(UPLOADS_DIR, safeSlug);

    const fileSize = generateAcademicPdf(pdfPath, {
      title: m.title,
      department: m.dept,
      semester: m.sem,
      subjectCode: m.subCode,
      subjectName: subject.name,
      materialType: m.type,
      unit: m.unit,
      sections: m.sections
    });

    const info = insertMat.run(
      m.title,
      m.description,
      m.dept,
      m.sem,
      subject.id,
      m.type,
      m.unit,
      safeSlug,
      `${m.subCode} - ${m.title.slice(0, 45)}.pdf`,
      fileSize,
      'application/pdf',
      adminUser ? adminUser.id : null,
      m.downloads || 0
    );

    if (idx < 2 && studentUser) {
      db.prepare('INSERT OR IGNORE INTO bookmarks (user_id, material_id) VALUES (?, ?)').run(
        studentUser.id,
        info.lastInsertRowid
      );
    }
    createdCount++;
  }

  return { seeded: true, materials: createdCount };
}

if (require.main === module) {
  const force = process.argv.includes('--force');
  const res = seedDatabaseIfEmpty({ force });
  console.log('Seed result:', res);
}

module.exports = { seedDatabaseIfEmpty, UPLOADS_DIR };

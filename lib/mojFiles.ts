// The official page of every quarterly deed file of the Ministry of Justice on the National Open Data Platform.
// Read on 30 Dec 2026: 88 deals (4 in each quarter) were looked up in these files, and reference number and price agreed.
// The Ministry publishes no page for a single deal. The Real Estate Market (srem.moj.gov.sa) shows deal records only
// after a Nafath sign-in, and its terms do not allow links to it without its approval, so it is never linked here.
const FILES: Record<string, string> = {
  '2021-Q2': 'a16043a1-0a6e-430c-84d9-9570d0150991',
  '2021-Q3': 'ff1354eb-a252-4af6-aa6a-48465f23cfae',
  '2021-Q4': 'ed3fcb12-0c4d-4726-a162-ccca0b458862',
  '2022-Q1': '5cd85ee3-eebb-4c3c-903d-c8fdcf66dfaf',
  '2022-Q2': 'bb7db946-705b-46ee-82d0-d4f010c45c5d',
  '2022-Q3': '79ae5941-a23e-424a-8af1-0c0501691dba',
  '2022-Q4': '3ca33a02-3ba2-497a-a331-a0f7442009f7',
  '2023-Q1': 'ed818df9-71ec-4cd7-99ea-8613405e9684',
  '2023-Q2': '35840b98-250d-4e50-bc8a-b561aa3de026',
  '2023-Q3': 'a530f315-f5b7-4693-9d12-e46c7208cb18',
  '2023-Q4': 'e0e477d7-753d-4fee-98de-a474987079e6',
  '2024-Q1': 'bb9624d4-17f1-446e-b14b-44604f9939d0',
  '2024-Q2': 'ec57c751-35c1-457c-b770-1b912bb0c705',
  '2024-Q3': 'b6ee330e-9bb0-4174-ad94-42dd27faadf0',
  '2024-Q4': '65b73189-cd27-4afa-9afd-b3a62ccdafaa',
  '2025-Q1': '0fd9a088-8bd9-4d8a-8d69-63eac103238d',
  '2025-Q2': 'ad218919-2014-4917-a85d-d4ec1a43c050',
  '2025-Q3': '5948497a-d84f-45a4-944c-50c59cff9629',
  '2025-Q4': '596f7335-afa5-4cb3-80a3-a1a67b947c35',
  '2026-Q1': '543ceeeb-4c3d-410e-a43a-dd2bdef1ab3c',
  '2026-Q2': '34e1da80-d4cd-4d65-bdc8-a8d48a7e7ee2',
  '2026-Q3': '7f7def72-977f-4bc2-a7b4-e60e87507252',
};

/** 2026-07-31 → 2026-Q3 */
export const quarterOf = (date: string) => `${date.slice(0, 4)}-Q${Math.ceil(Number(date.slice(5, 7)) / 3)}`;

/** The Ministry's own file that holds a deal of this date. A quarter not listed yet leads to the platform's list of files. */
export const officialFile = (date: string) => {
  const id = FILES[quarterOf(date)];
  return id ? `https://open.data.gov.sa/ar/datasets/view/${id}` : 'https://open.data.gov.sa/ar/datasets';
};

/** The lasting address of one deal on this platform: opens its card. */
export const dealPath = (d: { ref: string; deal_date: string }) => `/transactions?ref=${d.ref}&from=${d.deal_date}`;

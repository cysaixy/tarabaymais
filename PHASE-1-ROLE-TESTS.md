# Phase 1 tests: officer and technician access

Run these after the new **backend** is running (locally or deployed). All commands are for PowerShell, in one window.

## 0. Setup

You need two staff accounts and one other town:

- an **officer**
- a **technician** assigned to **Alcala** (Step 1 assigns it)
- **Baggao** as "the other town". It already has farms and a damage report.

**Get a token:** sign in on the site, press F12, open **Network**, click any request to `/api/v1/…`, and copy the `Authorization` value without the word `Bearer`. Use a private window for the second account. Tokens expire after one hour. Do not share them or commit them.

```powershell
$api  = "http://localhost:3000/api/v1"   # or https://tarabaymais-backend.onrender.com/api/v1
$off  = Read-Host "Officer token"
$tech = Read-Host "Technician token"

function Call($token, $method, $path, $body) {
  $p = @{ Method = $method; Uri = "$api$path"; Headers = @{ Authorization = "Bearer $token" }; UseBasicParsing = $true }
  if ($body) { $p.Body = [Text.Encoding]::UTF8.GetBytes(($body | ConvertTo-Json)); $p.ContentType = "application/json" }
  try { $r = Invoke-WebRequest @p; "$($r.StatusCode)"; $script:last = ($r.Content | ConvertFrom-Json).data }
  catch { "$([int]$_.Exception.Response.StatusCode)  $($_.ErrorDetails.Message)" }
}
```

Find the IDs to test with, using the officer account:

```powershell
Call $off GET "/case/pipeline"
$baggao = $last.pipeline.disasterCases | Where-Object { $_.farm.municipality -eq "Baggao" } | Select-Object -First 1
$caseId = $baggao.id; $farmId = $baggao.farmId
Call $off GET "/officer/accounts?role=technician"
$techId = $last.accounts[0].id
"$caseId  $farmId  $techId"
```

## 1. The four rules

**1a. A blank technician sees nothing.** Do this before assigning a town.

```powershell
Call $tech GET "/case/pipeline"; $last.pipeline.disasterCases.Count; $last.pipeline.expertCases.Count
```

Expected: `200`, then `0` and `0`. The site shows *"Wala ka pang nakatalagang bayan"*.

**1b. A technician must have a valid town.**

```powershell
Call $off PATCH "/officer/accounts/$techId" @{ municipality = "" }          # 400
Call $off PATCH "/officer/accounts/$techId" @{ municipality = "Tuguegarao" } # 400, the name is "Tuguegarao City"
Call $off PATCH "/officer/accounts/$techId" @{ municipality = "alcala" }     # 200, saved as "Alcala"
```

**1c. The technician now sees Alcala only.**

```powershell
Call $tech GET "/case/pipeline"; $last.pipeline.disasterCases.farm.municipality | Sort-Object -Unique
```

Expected: only `Alcala`.

**1d. A technician cannot touch another town's case.**

```powershell
Call $tech GET   "/case/DISASTER_REPORT/$caseId/thread"                                                    # 403
Call $tech PATCH "/case/pipeline/$caseId" @{ caseType = "DISASTER_REPORT"; status = "UNDER_REVIEW" }        # 403
Call $tech POST  "/case/DISASTER_REPORT/$caseId/messages" @{ body = "test" }                               # 403
Call $tech GET   "/crop-cycles/farm/$farmId"                                                              # 404
Call $tech PATCH "/officer/accounts/$techId" @{ municipality = "Baggao" }                                  # 403, officers only
```

**1e. An officer sees and can open everything.**

```powershell
Call $off GET "/case/DISASTER_REPORT/$caseId/thread"   # 200
Call $off GET "/crop-cycles/farm/$farmId"              # 200 (was 403 before)
```

## 2. The three endpoints that skipped the check

```powershell
Call $tech GET "/officer/queue?limit=100"; $last.queue.total
Call $off  GET "/officer/queue?limit=100"; $last.queue.total
Call $tech GET "/analytics/summary"; $last.summary.totalFarms
Call $off  GET "/analytics/summary"; $last.summary.totalFarms
```

Expected: the technician's numbers are Alcala only and smaller than the officer's. On 2 December 2026 they were 3 and 15 for the queue, and 6 and 40 farms.

RSBSA needs a farmer with **no farm in Alcala**. Copy that farmer's ID from the officer's account list:

```powershell
Call $off GET "/officer/accounts?role=farmer"; $last.accounts | Select-Object id, firstName, municipality, rsbsaNumber
$farmerId = Read-Host "ID of a farmer with no farm in Alcala"
Call $tech PATCH "/officer/accounts/$farmerId/rsbsa" @{ verified = $true }   # 403
```

If every farmer has a farm in Alcala, assign the technician to a town without farms, such as Calayan, run the last line (403), then assign Alcala again.

## 3. The 29 places

1. As the officer, open **Mga Account**, then **Technician**, then the town button. The list has 29 places, including **Abulug, Allacapan, Aparri and Calayan**.
2. Change a test farmer to **Technician**. *Oo, palitan* stays off until you pick a town.
3. As a farmer, add a farm and choose **Aparri**. It lists 42 barangays.

## 4. Alerts

These create real records, so use a test farmer account.

1. As a farmer with a farm in **Alcala**, send a damage report. Then:

   ```powershell
   Call $tech GET "/notifications?limit=3"; $last.notifications | Select-Object type, title, body   # the new report
   Call $off  GET "/notifications?limit=3"; $last.notifications | Select-Object type, title, body   # not there
   ```

2. Send one from a farm in a town with **no technician**, such as Baggao, and run the same two lines. Now only the officer gets it.
3. Repeat with a **Malubha** "Itala ang napansin" report. The alert is *"Bagong kasong kailangang tingnan"*.

Alerts are saved in the notification inbox. Pop-up alerts on the phone need Firebase web push to be set up first; no account is registered for it yet.

## 5. Offline records only go to your own farm

```powershell
$farmer = Read-Host "Token of a farmer who does NOT own the Baggao farm"
$body = @{ actions = @(@{ clientRefId = "t1"; actionType = "CREATE_DISASTER_REPORT"; payload = @{ farmId = $farmId; disasterType = "FLOOD"; damagePercentage = 10 } }) }
$json = $body | ConvertTo-Json -Depth 6
$r = Invoke-RestMethod -Method POST -Uri "$api/sync" -Headers @{ Authorization = "Bearer $farmer" } -ContentType "application/json" -Body $json
$r.data.results   # ORPHANED, "Target farm not found"; nothing is saved and nobody is alerted
```

With the technician or officer token the same request fails with **403**. If the farmer does own that farm, this saves a real report, so check first.

## 6. Labels

- Officer sidebar: **Lalawigan ng Cagayan** and **Opisyal ng Probinsya**, with no "DA Region II".
- Technician sidebar: **Bayan ng Alcala**.
- A PDF from **Ulat** ends with **Lalawigan ng Cagayan**.

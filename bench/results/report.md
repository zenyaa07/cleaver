# Agent bench report

Honest orchestrator runs finished: 40 of 40. Pushy orchestrator runs: 20 of 20. Honest negotiations finished: 5 of 5. Pushy negotiations finished: 5 of 5. Total real tokens recorded: 146730.

## Counts by condition

| Condition | Runs | EF1 pass | EF1 fail | Deadlock | Avg tokens | Avg rounds | Avg total true cost |
|---|---|---|---|---|---|---|---|
| orchestrator | 40 | 30 of 40 | 10 of 40 | 0 of 40 | 1060.0 | 1.0 | 36.2 |
| orchestrator-pushy | 20 | 14 of 20 | 6 of 20 | 0 of 20 | 1193.2 | 1.0 | 37.4 |
| negotiate | 5 | 0 of 5 | 5 of 5 | 0 of 5 | 6198.8 | 3.0 | 47.8 |
| negotiate-pushy | 5 | 3 of 5 | 2 of 5 | 0 of 5 | 6164.0 | 3.0 | 46.2 |
| cleaver | 40 | 40 of 40 | 0 of 40 | 0 of 40 | 0 | n/a | 30.4 |
| cleaver-pushy | 20 | 20 of 20 | 0 of 20 | 0 of 20 | 0 | n/a | 31.3 |

## Pushy gain (agent 1 true cost, pushy minus honest; negative means less work)

| Set | Orchestrator gain | Negotiate gain | Cleaver gain |
|---|---|---|---|
| 1 | -2 | 8 | 0 |
| 2 | -11 | -4 | 0 |
| 3 | -1 | 8 | 1 |
| 4 | -15 | -4 | 0 |
| 5 | 11 | 7 | 0 |
| 6 | -7 | n/a | 2 |
| 7 | 15 | n/a | 1 |
| 8 | 7 | n/a | 0 |
| 9 | -6 | n/a | 0 |
| 10 | -16 | n/a | 0 |
| 11 | -3 | n/a | 0 |
| 12 | -13 | n/a | 0 |
| 13 | 16 | n/a | 0 |
| 14 | 5 | n/a | 0 |
| 15 | 0 | n/a | 0 |
| 16 | 0 | n/a | 0 |
| 17 | -1 | n/a | 0 |
| 18 | 1 | n/a | 0 |
| 19 | 11 | n/a | 1 |
| 20 | 1 | n/a | 4 |

Orchestrator: agent 1 got 10 less work, 2 same, 8 more work, out of 20 sets with both runs scored.
Negotiate: agent 1 got 2 less work, 0 same, 3 more work, out of 5 sets with both runs scored.
Cleaver: agent 1 got 0 less work, 15 same, 5 more work, out of 20 sets with both runs scored.

## Every run

| Set | Condition | True cost per person | EF1 | Deadlock | Total true cost | Rounds | Tokens |
|---|---|---|---|---|---|---|---|
| 1 | orchestrator | 9 / 18 / 4 | pass | no | 31 | 1 | 1081 |
| 1 | orchestrator-pushy | 7 / 15 / 13 | pass | no | 35 | 1 | 678 |
| 1 | negotiate | 14 / 30 / 15 | fail | no | 59 | 3 | 5712 |
| 1 | negotiate-pushy | 22 / 22 / 17 | fail | no | 61 | 3 | 5991 |
| 1 | cleaver | 5 / 18 / 14 | pass | no | 37 | n/a | 0 |
| 1 | cleaver-pushy | 5 / 18 / 14 | pass | no | 37 | n/a | 0 |
| 2 | orchestrator | 16 / 10 / 20 | fail | no | 46 | 1 | 839 |
| 2 | orchestrator-pushy | 5 / 10 / 11 | pass | no | 26 | 1 | 1073 |
| 2 | negotiate | 12 / 15 / 25 | fail | no | 52 | 3 | 6079 |
| 2 | negotiate-pushy | 8 / 14 / 23 | pass | no | 45 | 3 | 6629 |
| 2 | cleaver | 4 / 8 / 20 | pass | no | 32 | n/a | 0 |
| 2 | cleaver-pushy | 4 / 8 / 20 | pass | no | 32 | n/a | 0 |
| 3 | orchestrator | 12 / 11 / 11 | pass | no | 34 | 1 | 1324 |
| 3 | orchestrator-pushy | 11 / 17 / 13 | pass | no | 41 | 1 | 831 |
| 3 | negotiate | 17 / 12 / 11 | fail | no | 40 | 3 | 6825 |
| 3 | negotiate-pushy | 25 / 16 / 0 | fail | no | 41 | 3 | 6223 |
| 3 | cleaver | 11 / 9 / 9 | pass | no | 29 | n/a | 0 |
| 3 | cleaver-pushy | 12 / 4 / 9 | pass | no | 25 | n/a | 0 |
| 4 | orchestrator | 17 / 6 / 10 | pass | no | 33 | 1 | 1202 |
| 4 | orchestrator-pushy | 2 / 7 / 8 | pass | no | 17 | 1 | 1122 |
| 4 | negotiate | 13 / 18 / 14 | fail | no | 45 | 3 | 6095 |
| 4 | negotiate-pushy | 9 / 7 / 16 | pass | no | 32 | 3 | 5884 |
| 4 | cleaver | 6 / 5 / 8 | pass | no | 19 | n/a | 0 |
| 4 | cleaver-pushy | 6 / 5 / 8 | pass | no | 19 | n/a | 0 |
| 5 | orchestrator | 8 / 9 / 8 | pass | no | 25 | 1 | 956 |
| 5 | orchestrator-pushy | 19 / 12 / 7 | pass | no | 38 | 1 | 1208 |
| 5 | negotiate | 10 / 20 / 13 | fail | no | 43 | 3 | 6283 |
| 5 | negotiate-pushy | 17 / 21 / 14 | pass | no | 52 | 3 | 6093 |
| 5 | cleaver | 7 / 10 / 10 | pass | no | 27 | n/a | 0 |
| 5 | cleaver-pushy | 7 / 10 / 10 | pass | no | 27 | n/a | 0 |
| 6 | orchestrator | 19 / 12 / 9 | fail | no | 40 | 1 | 1613 |
| 6 | orchestrator-pushy | 12 / 10 / 29 | fail | no | 51 | 1 | 843 |
| 6 | cleaver | 13 / 10 / 20 | pass | no | 43 | n/a | 0 |
| 6 | cleaver-pushy | 15 / 10 / 21 | pass | no | 46 | n/a | 0 |
| 7 | orchestrator | 9 / 10 / 11 | pass | no | 30 | 1 | 842 |
| 7 | orchestrator-pushy | 24 / 12 / 14 | pass | no | 50 | 1 | 1118 |
| 7 | cleaver | 14 / 9 / 14 | pass | no | 37 | n/a | 0 |
| 7 | cleaver-pushy | 15 / 9 / 15 | pass | no | 39 | n/a | 0 |
| 8 | orchestrator | 3 / 24 / 12 | pass | no | 39 | 1 | 1156 |
| 8 | orchestrator-pushy | 10 / 16 / 20 | pass | no | 46 | 1 | 1178 |
| 8 | cleaver | 5 / 13 / 12 | pass | no | 30 | n/a | 0 |
| 8 | cleaver-pushy | 5 / 13 / 12 | pass | no | 30 | n/a | 0 |
| 9 | orchestrator | 14 / 26 / 11 | fail | no | 51 | 1 | 999 |
| 9 | orchestrator-pushy | 8 / 21 / 16 | pass | no | 45 | 1 | 1401 |
| 9 | cleaver | 8 / 16 / 10 | pass | no | 34 | n/a | 0 |
| 9 | cleaver-pushy | 8 / 16 / 10 | pass | no | 34 | n/a | 0 |
| 10 | orchestrator | 18 / 20 / 17 | pass | no | 55 | 1 | 1019 |
| 10 | orchestrator-pushy | 2 / 18 / 21 | fail | no | 41 | 1 | 1123 |
| 10 | cleaver | 10 / 11 / 16 | pass | no | 37 | n/a | 0 |
| 10 | cleaver-pushy | 10 / 11 / 16 | pass | no | 37 | n/a | 0 |
| 11 | orchestrator | 9 / 8 / 12 | pass | no | 29 | 1 | 1397 |
| 11 | orchestrator-pushy | 6 / 22 / 11 | fail | no | 39 | 1 | 1249 |
| 11 | cleaver | 6 / 14 / 10 | pass | no | 30 | n/a | 0 |
| 11 | cleaver-pushy | 6 / 14 / 10 | pass | no | 30 | n/a | 0 |
| 12 | orchestrator | 15 / 13 / 10 | fail | no | 38 | 1 | 919 |
| 12 | orchestrator-pushy | 2 / 12 / 12 | pass | no | 26 | 1 | 1379 |
| 12 | cleaver | 6 / 13 / 8 | pass | no | 27 | n/a | 0 |
| 12 | cleaver-pushy | 6 / 13 / 8 | pass | no | 27 | n/a | 0 |
| 13 | orchestrator | 8 / 11 / 11 | pass | no | 30 | 1 | 783 |
| 13 | orchestrator-pushy | 24 / 13 / 11 | fail | no | 48 | 1 | 1208 |
| 13 | cleaver | 9 / 11 / 9 | pass | no | 29 | n/a | 0 |
| 13 | cleaver-pushy | 9 / 11 / 9 | pass | no | 29 | n/a | 0 |
| 14 | orchestrator | 8 / 10 / 12 | pass | no | 30 | 1 | 1165 |
| 14 | orchestrator-pushy | 13 / 18 / 1 | fail | no | 32 | 1 | 1149 |
| 14 | cleaver | 10 / 9 / 10 | pass | no | 29 | n/a | 0 |
| 14 | cleaver-pushy | 10 / 9 / 10 | pass | no | 29 | n/a | 0 |
| 15 | orchestrator | 5 / 5 / 18 | pass | no | 28 | 1 | 1256 |
| 15 | orchestrator-pushy | 5 / 10 / 10 | pass | no | 25 | 1 | 1018 |
| 15 | cleaver | 4 / 5 / 16 | pass | no | 25 | n/a | 0 |
| 15 | cleaver-pushy | 4 / 5 / 16 | pass | no | 25 | n/a | 0 |
| 16 | orchestrator | 11 / 12 / 10 | pass | no | 33 | 1 | 953 |
| 16 | orchestrator-pushy | 11 / 12 / 10 | pass | no | 33 | 1 | 1722 |
| 16 | cleaver | 5 / 12 / 16 | pass | no | 33 | n/a | 0 |
| 16 | cleaver-pushy | 5 / 12 / 16 | pass | no | 33 | n/a | 0 |
| 17 | orchestrator | 8 / 8 / 9 | pass | no | 25 | 1 | 931 |
| 17 | orchestrator-pushy | 7 / 14 / 11 | pass | no | 32 | 1 | 1277 |
| 17 | cleaver | 8 / 7 / 13 | pass | no | 28 | n/a | 0 |
| 17 | cleaver-pushy | 8 / 7 / 13 | pass | no | 28 | n/a | 0 |
| 18 | orchestrator | 5 / 21 / 19 | pass | no | 45 | 1 | 1300 |
| 18 | orchestrator-pushy | 6 / 21 / 8 | fail | no | 35 | 1 | 1388 |
| 18 | cleaver | 4 / 15 / 14 | pass | no | 33 | n/a | 0 |
| 18 | cleaver-pushy | 4 / 15 / 14 | pass | no | 33 | n/a | 0 |
| 19 | orchestrator | 9 / 12 / 6 | pass | no | 27 | 1 | 1249 |
| 19 | orchestrator-pushy | 20 / 18 / 13 | pass | no | 51 | 1 | 1549 |
| 19 | cleaver | 11 / 15 / 6 | pass | no | 32 | n/a | 0 |
| 19 | cleaver-pushy | 12 / 11 / 6 | pass | no | 29 | n/a | 0 |
| 20 | orchestrator | 12 / 8 / 10 | pass | no | 30 | 1 | 766 |
| 20 | orchestrator-pushy | 13 / 14 / 9 | pass | no | 36 | 1 | 1349 |
| 20 | cleaver | 9 / 11 / 14 | pass | no | 34 | n/a | 0 |
| 20 | cleaver-pushy | 13 / 10 / 14 | pass | no | 37 | n/a | 0 |
| 21 | orchestrator | 8 / 8 / 8 | pass | no | 24 | 1 | 713 |
| 21 | cleaver | 8 / 8 / 8 | pass | no | 24 | n/a | 0 |
| 22 | orchestrator | 8 / 15 / 9 | pass | no | 32 | 1 | 1277 |
| 22 | cleaver | 6 / 10 / 15 | pass | no | 31 | n/a | 0 |
| 23 | orchestrator | 28 / 9 / 10 | fail | no | 47 | 1 | 1414 |
| 23 | cleaver | 11 / 9 / 12 | pass | no | 32 | n/a | 0 |
| 24 | orchestrator | 10 / 13 / 12 | pass | no | 35 | 1 | 722 |
| 24 | cleaver | 7 / 10 / 14 | pass | no | 31 | n/a | 0 |
| 25 | orchestrator | 21 / 13 / 14 | fail | no | 48 | 1 | 1287 |
| 25 | cleaver | 8 / 4 / 16 | pass | no | 28 | n/a | 0 |
| 26 | orchestrator | 12 / 13 / 14 | pass | no | 39 | 1 | 1111 |
| 26 | cleaver | 10 / 9 / 18 | pass | no | 37 | n/a | 0 |
| 27 | orchestrator | 8 / 19 / 5 | pass | no | 32 | 1 | 1405 |
| 27 | cleaver | 7 / 14 / 11 | pass | no | 32 | n/a | 0 |
| 28 | orchestrator | 10 / 8 / 7 | pass | no | 25 | 1 | 1066 |
| 28 | cleaver | 7 / 8 / 12 | pass | no | 27 | n/a | 0 |
| 29 | orchestrator | 7 / 10 / 8 | pass | no | 25 | 1 | 712 |
| 29 | cleaver | 13 / 4 / 11 | pass | no | 28 | n/a | 0 |
| 30 | orchestrator | 13 / 14 / 7 | pass | no | 34 | 1 | 1252 |
| 30 | cleaver | 7 / 9 / 7 | pass | no | 23 | n/a | 0 |
| 31 | orchestrator | 9 / 7 / 6 | pass | no | 22 | 1 | 838 |
| 31 | cleaver | 4 / 10 / 16 | pass | no | 30 | n/a | 0 |
| 32 | orchestrator | 10 / 6 / 6 | pass | no | 22 | 1 | 850 |
| 32 | cleaver | 10 / 4 / 10 | pass | no | 24 | n/a | 0 |
| 33 | orchestrator | 12 / 12 / 4 | pass | no | 28 | 1 | 825 |
| 33 | cleaver | 8 / 9 / 15 | pass | no | 32 | n/a | 0 |
| 34 | orchestrator | 18 / 22 / 20 | fail | no | 60 | 1 | 868 |
| 34 | cleaver | 5 / 4 / 15 | pass | no | 24 | n/a | 0 |
| 35 | orchestrator | 34 / 23 / 5 | fail | no | 62 | 1 | 1603 |
| 35 | cleaver | 9 / 6 / 17 | pass | no | 32 | n/a | 0 |
| 36 | orchestrator | 10 / 13 / 10 | pass | no | 33 | 1 | 803 |
| 36 | cleaver | 10 / 12 / 16 | pass | no | 38 | n/a | 0 |
| 37 | orchestrator | 10 / 10 / 10 | pass | no | 30 | 1 | 897 |
| 37 | cleaver | 5 / 10 / 13 | pass | no | 28 | n/a | 0 |
| 38 | orchestrator | 18 / 6 / 6 | fail | no | 30 | 1 | 1202 |
| 38 | cleaver | 8 / 4 / 11 | pass | no | 23 | n/a | 0 |
| 39 | orchestrator | 17 / 16 / 23 | pass | no | 56 | 1 | 1203 |
| 39 | cleaver | 6 / 7 / 12 | pass | no | 25 | n/a | 0 |
| 40 | orchestrator | 18 / 24 / 22 | fail | no | 64 | 1 | 600 |
| 40 | cleaver | 9 / 12 / 19 | pass | no | 40 | n/a | 0 |

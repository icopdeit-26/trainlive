# Hostinger release preflight V3
Read-only operator commands:

`bash deploy/hostinger/preflight.sh --staging-check`

`bash deploy/hostinger/preflight.sh --release-check`

Both modes require explicit LMS=false, encrypted offsite target and approved VPS IPv4 with DNS verification. Staging mode requires staging-trainlive.rtiinstitute.id. Use a dedicated staging VPS, separate database/volumes and independent secrets; this script does not verify server isolation by itself. Never copy production credentials or run a production cutover from staging. Passing this configuration check is not UAT, independent security approval, recovery evidence or permission to deploy. Existing preflight mode remains available. No deployment performed.

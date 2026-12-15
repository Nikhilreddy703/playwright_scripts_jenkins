// Playwright POC pipeline: pick DEV / STG / PROD, run 50 tests, email the summary.
//
// One-time Jenkins setup (see README.md):
//   1. Node.js 18+ installed on the agent (or NodeJS plugin + tools{} block)
//   2. Email Extension plugin configured under Manage Jenkins > System > "Extended E-mail Notification"
//      (SMTP server + credentials live ONLY in Jenkins, nothing mail-related is stored in this repo)

def run(String cmd) { isUnix() ? sh(cmd) : bat(cmd) }
def runStatus(String cmd) { isUnix() ? sh(returnStatus: true, script: cmd) : bat(returnStatus: true, script: cmd) }

pipeline {
    agent any

    options {
        timestamps()
        timeout(time: 30, unit: 'MINUTES')
        buildDiscarder(logRotator(numToKeepStr: '30', artifactNumToKeepStr: '10'))
    }

    parameters {
        choice(name: 'ENV', choices: ['DEV', 'STG', 'PROD'], description: 'Environment to run the tests against')
        string(name: 'MAIL_TO', defaultValue: 'lead@yourcompany.com', description: 'Lead email (To)')
        string(name: 'MAIL_CC', defaultValue: 'you@yourcompany.com', description: 'Your email (CC)')
        booleanParam(name: 'DEMO_FAILURES', defaultValue: true, description: 'true = 5 tests fail on purpose (POC demo). false = all 50 should pass')
    }

    environment {
        CI           = 'true'
        TEST_ENV     = "${params.ENV}"
        DEMO_FAILURES = "${params.DEMO_FAILURES}"
        REPORT_TZ    = 'Asia/Kolkata'
        // Run history is kept in <workspace>/history/history.json (set HISTORY_DIR to a permanent folder if agents are ephemeral)
    }

    stages {
        stage('Checkout') {
            steps {
                checkout scm
                script {
                    currentBuild.displayName = "#${env.BUILD_NUMBER} ${params.ENV}"
                    echo "Environment: ${params.ENV}"
                }
            }
        }

        stage('Install') {
            steps {
                script {
                    run('npm ci')
                    // --with-deps installs Linux system libraries; not needed on Windows
                    run(isUnix() ? 'npx playwright install --with-deps chromium' : 'npx playwright install chromium')
                }
            }
        }

        stage('Run Playwright tests') {
            steps {
                script {
                    // tests failing must not stop the pipeline - we still want the email
                    def rc = runStatus('npx playwright test')
                    if (rc != 0) {
                        currentBuild.result = 'UNSTABLE'
                        echo 'Some tests failed - build marked UNSTABLE'
                    }
                }
            }
        }
    }

    post {
        always {
            script {
                String by = 'Jenkins'
                try { by = currentBuild.getBuildCauses()[0].shortDescription } catch (ignored) { }
                // 1) the script only BUILDS the email: email-subject.txt, email-preview.html (body), email-attachments/
                withEnv(["TRIGGERED_BY=${by}"]) {
                    run('node scripts/send-report.js')
                }
                // 2) Jenkins Email Extension plugin SENDS it, using the SMTP settings from Manage Jenkins > System
                emailext(
                    to: params.MAIL_TO,
                    cc: params.MAIL_CC,
                    subject: readFile('email-subject.txt').trim(),
                    body: readFile('email-preview.html'),
                    mimeType: 'text/html',
                    attachmentsPattern: 'email-attachments/*'
                )
            }
            archiveArtifacts artifacts: 'playwright-report/**, results/results.json, email-preview.html', allowEmptyArchive: true
            script {
                try {   // needs the 'HTML Publisher' plugin; skipped if it is not installed
                    publishHTML(target: [reportName: 'Playwright Report', reportDir: 'playwright-report', reportFiles: 'index.html',
                                         keepAll: true, alwaysLinkToLastBuild: true, allowMissing: true])
                } catch (err) { echo 'HTML Publisher plugin not available - open the zip from the email instead' }
            }
        }
    }
}


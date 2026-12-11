<?php
/**
 * Plugin Name: Plenum CRM Connector
 * Description: Sends Fluent Forms submissions to the Plenum CRM, server to server. Adds nothing to the site's pages or forms.
 * Version: 1.1.0
 * Requires PHP: 7.4
 * Author: H SCALE
 *
 * How it works
 * - On activation the plugin creates its own secret key. It never leaves this site except in
 *   the Authorization header of the calls to the CRM. Settings > Plenum CRM shows only the key's
 *   SHA-256 fingerprint, which is registered in the CRM (lead_sources.server_key_hash).
 * - After Fluent Forms saves an entry of a watched form, the plugin posts a copy of the lead to
 *   the CRM once the visitor already has their answer. Failures are retried by WP-Cron.
 * - A small inline script (no markup, no styles) remembers the ad click (gclid/gbraid/wbraid and
 *   UTMs) in a first-party cookie for 90 days, because cached pages never reach PHP.
 * - SMS consent: the forms have a required "sms_consent" checkbox (Fluent Forms Terms &
 *   Conditions field) whose text is PLENUM_CRM_CONSENT_VERSION in the CRM. When it is checked the
 *   consent goes with the lead, with the visitor's IP and user agent. Without it the CRM saves the
 *   lead as "call only" and does not text it automatically.
 */

if (!defined('ABSPATH')) {
    exit;
}

const PLENUM_CRM_ENDPOINT = 'https://crm-hp.vercel.app/api/integrations/site-lead';
const PLENUM_CRM_FORMS = array(3, 4);
const PLENUM_CRM_COOKIE = 'plenum_attr';
const PLENUM_CRM_MAX_ATTEMPTS = 5;
// Must match the checkbox text and tenant_settings.consent_texts in the CRM.
const PLENUM_CRM_CONSENT_VERSION = 'draft-2026-12-04';

/** Fluent Forms service label => CRM service_type. */
function plenum_crm_services() {
    return array(
        // Estimate popup (#4)
        'Heat Pumps' => 'heat_pump',
        'Hybrid Heating' => 'hybrid_heating',
        'Mini-Splits' => 'mini_split',
        'Indoor Air Quality' => 'indoor_air_quality',
        'Duct Cleaning' => 'duct_cleaning',
        'Repair' => 'repair',
        'Maintenance / Tune-up' => 'maintenance',
        'Other' => 'other',
        // Contact form (#3)
        'New installation / System replacement' => 'replacement',
        'Heating or AC repair' => 'repair',
        'Mini-split installation' => 'mini_split',
        'Heat pump + Mass Save rebates' => 'heat_pump',
        'Other / Not sure' => 'other',
    );
}

// ---------------------------------------------------------------------------------------------
// Secret key
// ---------------------------------------------------------------------------------------------

register_activation_hook(__FILE__, 'plenum_crm_secret');

function plenum_crm_secret() {
    $secret = get_option('plenum_crm_secret');
    if (!$secret) {
        $secret = 'plenum-site-' . bin2hex(random_bytes(32));
        add_option('plenum_crm_secret', $secret, '', 'no');
    }
    return $secret;
}

// ---------------------------------------------------------------------------------------------
// Ad click attribution (invisible: a cookie, nothing on the page)
// ---------------------------------------------------------------------------------------------

add_action('wp_footer', 'plenum_crm_attribution_script', 99);

function plenum_crm_attribution_script() {
    ?>
<script id="plenum-crm-attr">
(function(){try{var q=new URLSearchParams(location.search),k=["gclid","gbraid","wbraid","utm_source","utm_medium","utm_campaign","utm_term","utm_content"],a={},n=0;
k.forEach(function(p){var v=q.get(p);if(v){a[p]=v.slice(0,200);n++;}});if(!n)return;
a.landing_url=location.href.slice(0,1000);if(document.referrer)a.referrer=document.referrer.slice(0,1000);a.first_seen_at=new Date().toISOString();
document.cookie="<?php echo esc_js(PLENUM_CRM_COOKIE); ?>="+encodeURIComponent(JSON.stringify(a))+";path=/;max-age=7776000;SameSite=Lax"+(location.protocol==="https:"?";Secure":"");}catch(e){}})();
</script>
    <?php
}

function plenum_crm_attribution_from_cookie() {
    if (empty($_COOKIE[PLENUM_CRM_COOKIE])) {
        return array();
    }
    $data = json_decode(wp_unslash($_COOKIE[PLENUM_CRM_COOKIE]), true);
    if (!is_array($data)) {
        return array();
    }
    $keys = array('gclid', 'gbraid', 'wbraid', 'utm_source', 'utm_medium', 'utm_campaign', 'utm_term',
        'utm_content', 'landing_url', 'referrer', 'first_seen_at');
    $out = array();
    foreach ($keys as $key) {
        if (isset($data[$key]) && is_string($data[$key]) && $data[$key] !== '') {
            $out[$key] = substr($data[$key], 0, 1000);
        }
    }
    return $out;
}

// ---------------------------------------------------------------------------------------------
// Fluent Forms submission => CRM
// ---------------------------------------------------------------------------------------------

add_action('fluentform/submission_inserted', 'plenum_crm_on_submission', 20, 3);

function plenum_crm_on_submission($entry_id, $form_data, $form) {
    try {
        $form_id = is_object($form) && isset($form->id) ? (int) $form->id : 0;
        if (!in_array($form_id, PLENUM_CRM_FORMS, true) || !is_array($form_data)) {
            return;
        }
        $payload = plenum_crm_payload($form_data);
        if (!$payload) {
            return;
        }
        $job = array('payload' => $payload, 'form_id' => $form_id, 'entry_id' => (int) $entry_id);
        // Send after the visitor already got the "thank you" (the CRM never slows the form down).
        add_action('shutdown', function () use ($job) {
            if (function_exists('litespeed_finish_request')) {
                litespeed_finish_request();
            } elseif (function_exists('fastcgi_finish_request')) {
                fastcgi_finish_request();
            }
            plenum_crm_send($job, 1);
        });
    } catch (\Throwable $e) {
        // Never break the site's form.
    }
}

/** Builds the CRM payload from the entry. Returns null when there is no phone. */
function plenum_crm_payload(array $d) {
    $first = plenum_crm_text($d, array('first_name'));
    $last = plenum_crm_text($d, array('last_name'));
    if (isset($d['names']) && is_array($d['names'])) {
        $first = $first ?: plenum_crm_text($d['names'], array('first_name'));
        $last = $last ?: plenum_crm_text($d['names'], array('last_name'));
    }
    $full = plenum_crm_text($d, array('full_name', 'name'));
    if ($first === '' && $full !== '') {
        $parts = preg_split('/\s+/', $full);
        $first = (string) array_shift($parts);
        $last = implode(' ', $parts);
    }
    $phone = plenum_crm_text($d, array('phone', 'phone_number'));
    if ($phone === '') {
        return null;
    }

    $address = isset($d['address_1']) && is_array($d['address_1']) ? $d['address_1'] : array();
    $service = plenum_crm_text($d, array('service', 'service_needed'));
    $notes = array_filter(array(
        $service !== '' ? 'Service: ' . $service : '',
        plenum_crm_text($d, array('i_am_a')) !== '' ? 'I am a: ' . plenum_crm_text($d, array('i_am_a')) : '',
        plenum_crm_text($d, array('how_soon')) !== '' ? 'How soon: ' . plenum_crm_text($d, array('how_soon')) : '',
        plenum_crm_text($d, array('message', 'project_details')),
    ));

    $payload = array(
        'first_name' => $first !== '' ? substr($first, 0, 80) : 'Website lead',
        'last_name' => substr($last, 0, 80),
        'phone' => substr($phone, 0, 30),
        'email' => plenum_crm_text($d, array('email')),
        'address_line1' => plenum_crm_text($d, array('street_address')) ?: plenum_crm_text($address, array('address_line_1')),
        'city' => plenum_crm_text($d, array('city')) ?: plenum_crm_text($address, array('city')),
        'zip' => plenum_crm_text($d, array('zip_code', 'zip')) ?: plenum_crm_text($address, array('zip')),
        'message' => substr(implode("\n", $notes), 0, 1000),
        'page_url' => plenum_crm_page_url(),
        'client_ip' => plenum_crm_client_ip(),
        'client_user_agent' => isset($_SERVER['HTTP_USER_AGENT']) ? substr(sanitize_text_field(wp_unslash($_SERVER['HTTP_USER_AGENT'])), 0, 500) : '',
    );
    if (plenum_crm_checked($d, 'sms_consent')) {
        $payload['consent'] = 'true';
        $payload['consent_version'] = PLENUM_CRM_CONSENT_VERSION;
    }
    $services = plenum_crm_services();
    if (isset($services[$service])) {
        $payload['service_type'] = $services[$service];
    }
    // The CRM rejects a malformed email or ZIP; drop them instead of losing the lead.
    if ($payload['email'] !== '' && !is_email($payload['email'])) {
        $payload['email'] = '';
    }
    if ($payload['zip'] !== '' && !preg_match('/^\d{5}(-\d{4})?$/', $payload['zip'])) {
        $payload['zip'] = '';
    }

    $attribution = plenum_crm_attribution_from_cookie();
    // Fallback: the click id may still be in the URL of the page with the form.
    if (empty($attribution) && $payload['page_url'] !== '') {
        $query = wp_parse_url($payload['page_url'], PHP_URL_QUERY);
        if ($query) {
            parse_str($query, $params);
            foreach (array('gclid', 'gbraid', 'wbraid', 'utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content') as $key) {
                if (!empty($params[$key]) && is_string($params[$key])) {
                    $attribution[$key] = substr($params[$key], 0, 200);
                }
            }
        }
    }
    // Empty values are left out (the CRM validates the format of whatever is present).
    return array_filter(array_merge($payload, $attribution), function ($value) {
        return $value !== '';
    });
}

/** A Fluent checkbox arrives as "on" or the label (string) or a list of labels (array). */
function plenum_crm_checked(array $d, $key) {
    if (!isset($d[$key])) {
        return false;
    }
    $value = $d[$key];
    if (is_array($value)) {
        return count(array_filter($value, 'strlen')) > 0;
    }
    $value = strtolower(trim((string) $value));
    return $value !== '' && !in_array($value, array('0', 'false', 'off', 'no'), true);
}

function plenum_crm_text(array $d, array $keys) {
    foreach ($keys as $key) {
        if (isset($d[$key]) && is_scalar($d[$key])) {
            $value = trim(sanitize_textarea_field((string) $d[$key]));
            if ($value !== '') {
                return $value;
            }
        }
    }
    return '';
}

function plenum_crm_page_url() {
    $url = isset($_SERVER['HTTP_REFERER']) ? esc_url_raw(wp_unslash($_SERVER['HTTP_REFERER'])) : '';
    return wp_http_validate_url($url) ? substr($url, 0, 500) : '';
}

function plenum_crm_client_ip() {
    foreach (array('HTTP_CF_CONNECTING_IP', 'HTTP_X_FORWARDED_FOR', 'REMOTE_ADDR') as $header) {
        if (empty($_SERVER[$header])) {
            continue;
        }
        $ip = trim(explode(',', wp_unslash($_SERVER[$header]))[0]);
        if (filter_var($ip, FILTER_VALIDATE_IP)) {
            return $ip;
        }
    }
    return '';
}

// ---------------------------------------------------------------------------------------------
// Sending, retries and a small log (no personal data in the log)
// ---------------------------------------------------------------------------------------------

add_action('plenum_crm_retry', 'plenum_crm_send', 10, 2);

function plenum_crm_send($job, $attempt) {
    $response = wp_remote_post(PLENUM_CRM_ENDPOINT, array(
        'timeout' => 15,
        'headers' => array(
            'Content-Type' => 'application/json',
            'Authorization' => 'Bearer ' . plenum_crm_secret(),
        ),
        'body' => wp_json_encode($job['payload']),
    ));
    $code = is_wp_error($response) ? 0 : (int) wp_remote_retrieve_response_code($response);
    $error = is_wp_error($response) ? $response->get_error_message() : '';
    if ($code >= 400 && $code < 500) {
        $body = json_decode(wp_remote_retrieve_body($response), true);
        $error = is_array($body) ? trim(($body['error'] ?? '') . ' ' . implode(',', (array) ($body['fields'] ?? array()))) : '';
    }
    plenum_crm_log($job, $attempt, $code, $error);

    // Server errors and timeouts are retried (5 min, 20 min, 1h, 4h). 4xx means bad data or key.
    if (($code === 0 || $code >= 500) && $attempt < PLENUM_CRM_MAX_ATTEMPTS) {
        $delays = array(1 => 300, 2 => 1200, 3 => 3600, 4 => 14400);
        wp_schedule_single_event(time() + $delays[$attempt], 'plenum_crm_retry', array($job, $attempt + 1));
    }
}

function plenum_crm_log($job, $attempt, $code, $error) {
    $log = get_option('plenum_crm_log', array());
    array_unshift($log, array(
        'at' => current_time('mysql'),
        'form' => $job['form_id'],
        'entry' => $job['entry_id'],
        'attempt' => $attempt,
        'status' => $code,
        'error' => substr((string) $error, 0, 200),
    ));
    update_option('plenum_crm_log', array_slice($log, 0, 30), 'no');
}

// ---------------------------------------------------------------------------------------------
// Settings > Plenum CRM (admins only)
// ---------------------------------------------------------------------------------------------

add_action('admin_menu', function () {
    add_options_page('Plenum CRM', 'Plenum CRM', 'manage_options', 'plenum-crm', 'plenum_crm_admin_page');
});

function plenum_crm_admin_page() {
    if (!current_user_can('manage_options')) {
        return;
    }
    $fingerprint = hash('sha256', plenum_crm_secret());
    $log = get_option('plenum_crm_log', array());
    echo '<div class="wrap"><h1>Plenum CRM</h1>';
    echo '<p>Entries of forms #' . esc_html(implode(', #', PLENUM_CRM_FORMS)) . ' are copied to the CRM. Nothing is added to the site\'s pages or forms.</p>';
    echo '<p><strong>Key fingerprint</strong> (register this in the CRM; the key itself never leaves this site):<br><code id="plenum-crm-fingerprint">' . esc_html($fingerprint) . '</code></p>';
    echo '<h2>Last sends</h2>';
    if (!$log) {
        echo '<p>None yet.</p>';
    } else {
        echo '<table class="widefat striped"><thead><tr><th>When</th><th>Form</th><th>Entry</th><th>Attempt</th><th>HTTP</th><th>Error</th></tr></thead><tbody>';
        foreach ($log as $row) {
            echo '<tr><td>' . esc_html($row['at']) . '</td><td>' . esc_html($row['form']) . '</td><td>' . esc_html($row['entry']) . '</td><td>' . esc_html($row['attempt']) . '</td><td>' . esc_html($row['status']) . '</td><td>' . esc_html($row['error']) . '</td></tr>';
        }
        echo '</tbody></table>';
    }
    echo '</div>';
}

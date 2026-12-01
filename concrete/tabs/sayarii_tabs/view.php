<?php defined("C5_EXECUTE") or die("Access Denied.");
/*
 * Sayarii Tabs: custom template for the tabs block.
 * https://github.com/TychoDreq/sayarii-tools
 *
 * Pick the look here: 'folder', 'underline' or 'pill'.
 */
$style = 'folder';

// Unique per block, so several tab blocks can share a page.
$uid = 'sytabs-' . (isset($bID) ? (int) $bID : mt_rand(1000, 9999));

$runOnce = isset($runOnce) ? $runOnce : '';
$offset = isset($offset) ? $offset : '';
$animation = isset($animation) ? $animation : '';
$animationSpeed = isset($animationSpeed) ? $animationSpeed : '';
$buttonPosition = isset($buttonPosition) ? $buttonPosition : '';

if (isset($chooseAnimation) && trim($chooseAnimation) != "" && isset($chooseAnimation_options) && array_key_exists($chooseAnimation, $chooseAnimation_options)) {
    $animation = "animated " . $chooseAnimation;
}
if (isset($animationOffset) && trim($animationOffset) != "") {
    $offset = "data-appear-top-offset='" . h($animationOffset) . "'";
}
if (isset($animateOnce) && trim($animateOnce) != "") {
    $runOnce = ($animateOnce == 1 ? "animate-once" : "");
}

// Keep only tabs that have both a heading and content, so headings and panels always line up.
$tabs = array();
if (!empty($addTabs_items)) {
    foreach ($addTabs_items as $item) {
        $heading = isset($item["tabHeading"]) ? trim($item["tabHeading"]) : '';
        $content = isset($item["tabContent"]) ? $item["tabContent"] : '';
        if ($heading != '' && trim($content) != '') {
            $tabs[] = array('heading' => $heading, 'content' => $content);
        }
    }
}
?>

<?php if (!empty($tabs)) : ?>
<div class="animated-parent <?php echo $buttonPosition . " " . $runOnce; ?>" <?php echo $offset; ?>>
    <div class="sy-tabs sy-tabs--<?php echo h($style); ?> <?php echo $animation . " " . $animationSpeed; ?>" id="<?php echo $uid; ?>">
        <ul class="sy-tabs__list" role="tablist">
            <?php foreach ($tabs as $i => $tab) : $n = $i + 1; ?>
                <li class="sy-tabs__tab" role="tab"
                    id="<?php echo $uid . '-tab-' . $n; ?>"
                    aria-controls="<?php echo $uid . '-panel-' . $n; ?>"
                    aria-selected="<?php echo $n == 1 ? 'true' : 'false'; ?>"
                    tabindex="<?php echo $n == 1 ? '0' : '-1'; ?>">
                    <?php echo h($tab['heading']); ?>
                </li>
            <?php endforeach; ?>
        </ul>
        <div class="sy-tabs__panels">
            <?php foreach ($tabs as $i => $tab) : $n = $i + 1; ?>
                <div class="sy-tabs__panel<?php echo $n == 1 ? ' is-active' : ''; ?>" role="tabpanel"
                     id="<?php echo $uid . '-panel-' . $n; ?>"
                     aria-labelledby="<?php echo $uid . '-tab-' . $n; ?>">
                    <div class="sy-tabs__body"><?php echo $tab['content']; ?></div>
                </div>
            <?php endforeach; ?>
        </div>
    </div>
</div>

<script>
(function () {
    var root = document.getElementById('<?php echo $uid; ?>');
    if (!root || root.getAttribute('data-sy-ready')) return;
    root.setAttribute('data-sy-ready', '1');
    var tabs = root.querySelectorAll('.sy-tabs__tab');
    function show(tab, focus) {
        for (var i = 0; i < tabs.length; i++) {
            var on = tabs[i] === tab;
            tabs[i].setAttribute('aria-selected', on ? 'true' : 'false');
            tabs[i].setAttribute('tabindex', on ? '0' : '-1');
            var panel = document.getElementById(tabs[i].getAttribute('aria-controls'));
            if (panel) panel.classList.toggle('is-active', on);
        }
        if (focus) tab.focus();
        if (tab.scrollIntoView) tab.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    }
    for (var i = 0; i < tabs.length; i++) {
        tabs[i].addEventListener('click', function () { show(this, false); });
        tabs[i].addEventListener('keydown', function (e) {
            var list = Array.prototype.slice.call(tabs), k = list.indexOf(this), next = null;
            if (e.key === 'ArrowRight') next = list[(k + 1) % list.length];
            else if (e.key === 'ArrowLeft') next = list[(k - 1 + list.length) % list.length];
            else if (e.key === 'Home') next = list[0];
            else if (e.key === 'End') next = list[list.length - 1];
            else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); show(this, false); return; }
            if (next) { e.preventDefault(); show(next, true); }
        });
    }
})();
</script>
<?php endif; ?>

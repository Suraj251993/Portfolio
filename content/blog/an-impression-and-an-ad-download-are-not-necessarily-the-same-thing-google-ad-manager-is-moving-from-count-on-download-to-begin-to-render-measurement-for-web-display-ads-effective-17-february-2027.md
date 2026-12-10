---
title: An impression and an ad download are not necessarily the same
  thing.  Google Ad Manager is moving from Count-on-Download to Begin-to-Render
  measurement for web display ads, effective 17 February 2027.
status: published
date: 2026-12-10
category: Analysis
summary: >-
  There is a small but important difference between an advertisement being
  downloaded and an advertisement actually starting to appear on someone’s
  screen.


  For years, digital advertising has relied on different impression-counting methodologies across platforms, formats and measurement providers. While these methodologies have served the industry, they have also created a familiar problem: the number of impressions reported does not always tell the complete story of what happened when an ad was delivered.


  Google is now addressing part of this problem.
cover: /images/blog/32a77fee-abc4-4908-ac56-142d82cc2645.png
---
By Suraj Prakash | AdTech & MarTech Industry Perspective


An Impression Should Mean More Than an Ad Download: Google’s Move to Begin-to-Render Changes the Measurement Conversation

Google Ad Manager and AdSense will move web display impression counting from Count-on-Download (COD) to Begin-to-Render (BTR), starting 17 February 2027.

At first glance, this may look like a technical measurement update. But I believe its implications are much bigger. It raises an important question for the entire advertising ecosystem:

Should an impression be counted when an ad starts downloading, or when the creative actually begins to appear on the user’s device?

For advertisers, publishers, SSPs, DSPs and measurement partners, the answer has a direct connection with reporting accuracy, campaign delivery and commercial accountability.

Understanding the difference: Count-on-Download vs Begin-to-Render

Let’s understand the difference through a simple example.

Imagine a user visits a news website. An advertising placement is available, and the publisher’s ad server receives an ad request. An advertiser wins the opportunity through programmatic bidding.

The creative is selected and starts downloading to the user’s device.

Under the existing Count-on-Download methodology, an impression can be counted when the creative starts downloading, even if the user leaves the page before the creative has finished loading and begun rendering.

This creates a gap between an ad being downloaded and an ad actually starting to appear.

Begin-to-Render introduces a stricter measurement point.

Instead of counting the impression when the creative starts downloading, BTR counts it when the creative has successfully loaded and started rendering on the user’s device.

The difference is important.

Measurement stage	- What happens

Ad request	- The publisher’s page requests an advertisement.

Ad selection	- The ad server or programmatic ecosystem selects a creative.

Creative download	- The creative starts downloading to the device.

Begin-to-Render	- The creative successfully loads and starts rendering.

Viewability	- Separate viewability criteria determine whether the ad meets the applicable visibility requirements.


BTR does not confirm that a person has seen, noticed or engaged with the advertisement. It establishes a stronger technical indication that the creative has started appearing.

That is an important distinction. An impression and a viewable impression are not interchangeable.

Why does this change matter now?

The advertising ecosystem has become increasingly dependent on programmatic transactions.

An advertiser buys inventory through a DSP. The DSP connects with exchanges and SSPs. The publisher makes inventory available through its ad server. Measurement partners and verification providers then evaluate campaign delivery.

Every participant has its own reporting requirements, integrations and measurement processes.

This creates a challenge when two platforms count the same advertising activity differently.

For example, a publisher may report an impression when the creative begins downloading, while a buying platform or measurement partner uses a rendering-based methodology.

Both platforms may be technically following their respective measurement rules, but the reported numbers may not match.

This is where BTR becomes important.

Google’s objective is to bring web display impression measurement closer to the methodology already used for other inventory types and to align more closely with buy-side measurement.

Google already uses or supports BTR-compliant measurement for native, app and video inventory. The February 2027 change extends this approach to web display banners across desktop, mobile web and CTV.

In my view, the bigger opportunity is not simply reducing reporting discrepancies. It is creating a more consistent foundation for measuring advertising delivery across the ecosystem.

A practical user journey: What actually changes for each player?

Let’s take a programmatic campaign and understand how the change affects the different participants.

1. The advertiser: Paying for a more meaningful delivery event

Imagine an advertiser launching a display campaign through a DSP.

The campaign has a defined budget and an agreed impression target. The advertiser expects the campaign to deliver the contracted volume.

Under a download-based methodology, an impression may be recorded even when the user leaves the page before the creative starts rendering.

With BTR, the impression is counted at a later point in the delivery process.

This gives the advertiser a stronger technical basis for understanding what was actually delivered.

The benefit is particularly relevant when advertisers compare delivery reports across buying platforms, publishers and independent measurement partners.

However, this does not mean that every BTR impression was visible for a meaningful duration. Viewability and attention measurement remain separate requirements.

The real benefit: Better alignment between the impression reported and the advertising creative beginning to appear.

2. The publisher: Understanding the quality of inventory delivery

For publishers, this change has a direct operational implication.

Consider a publisher delivering millions of display ad requests across its website.

Some creatives may load quickly. Others may take longer because of creative weight, external scripts, third-party dependencies or the number of partners involved in the supply chain.

Some users may also leave the page before the creative begins rendering.

Under BTR, these situations matter because the impression is not counted simply because the download started.

Publishers will therefore need to understand how their inventory performs beyond ad requests and download activity.

Creative rendering performance, page experience and supply-chain efficiency become increasingly important.

Google also provides publishers with reporting options to compare their existing Count-on-Download impressions with Begin-to-Render impressions.

This is useful because publishers can identify where the largest differences are occurring before the transition.

The real benefit: Publishers get a stronger incentive to improve the actual delivery experience instead of concentrating only on the number of ad requests and downloaded creatives.

3. The SSP: Supply quality becomes more important

This is one of the more interesting implications for SSPs.

An SSP is responsible for connecting publisher inventory with buying demand. Its performance is often evaluated through fill rate, bid participation, win rate, revenue and impression delivery.

But what happens when an impression is won and the creative is downloaded, yet it never successfully starts rendering?

The SSP may have participated successfully in the auction, but the final advertising delivery has not reached the same measurement point.

With BTR, the quality of the complete delivery chain becomes more important.

An SSP should pay closer attention to:

* Creative loading and rendering performance.
* Supply-chain latency.
* Number of intermediary connections.
* Third-party script dependencies.
* Differences between won impressions, downloaded creatives and rendered impressions.

Google specifically highlights that additional supply-chain hops can increase creative delivery time and result in fewer creatives reaching the rendering stage.

This is an important observation for the wider programmatic ecosystem.

More connections do not automatically mean better supply quality.

The real benefit: SSPs have a stronger reason to optimise the delivery path, reduce unnecessary complexity and improve the quality of impressions delivered to buyers.

4. The DSP: Better alignment between buying and delivery measurement

For DSPs, measurement consistency is particularly important.

A DSP needs to evaluate campaign performance, manage budgets, optimise bidding and report results to advertisers.

If the buying platform and the publisher-side platform use different impression-counting methodologies, discrepancies can complicate campaign reconciliation.

BTR helps bring the measurement point closer together.

This can make it easier for buying platforms and publishers to compare impression delivery and investigate differences.

However, it is important to understand that BTR does not automatically eliminate every discrepancy.

Different invalid-traffic filters, reporting windows, tracking implementations and third-party measurement methods can still produce different numbers.

The real benefit: A more consistent technical definition of display impression delivery across the buy-side and sell-side.

5. Measurement and verification partners: A stronger measurement foundation

Measurement providers play an important role in the advertising ecosystem.

They help advertisers and publishers understand campaign delivery, viewability, invalid traffic and other performance indicators.

When the underlying impression definition differs between platforms, measurement and reconciliation become more complicated.

BTR provides a more consistent starting point for understanding when an impression has been generated.

It does not replace independent verification or viewability measurement.

Instead, it strengthens one of the foundational events used in advertising measurement.

The commercial impact: Why publishers should prepare for a difference in impression numbers

One area deserves particular attention.

Following the transition, publishers may notice a decrease in reported web display impressions.

This does not necessarily mean that their website traffic has declined, their inventory has reduced or their monetisation performance has deteriorated.

The counting methodology itself is becoming stricter.

For example, consider a hypothetical publisher:

* Existing Count-on-Download impressions: 10 million.
* Impressions that meet the Begin-to-Render definition: 9 million.
* Difference: 1 million impressions.

In this illustrative example, the reported impression volume would be 10% lower under BTR.

These are hypothetical figures, not Google’s reported industry averages or an estimate of the actual impact on publishers.

The actual difference will depend on the publisher’s inventory, creative performance, device mix and delivery infrastructure.

This is why publishers should not compare pre-transition and post-transition impression numbers without accounting for the measurement change.

There may also be implications for campaign forecasting and commercial agreements.

Google has already updated its Ad Manager forecasting models, beginning on or after 3 December 2026, to help publishers manage campaigns running across the transition.

Before 17 February 2027, forecasts continue to reflect Count-on-Download levels. From the transition date, forecasting applies adjustments based on historical BTR-to-COD ratios.

This is a particularly important operational step because publishers need to avoid overbooking inventory against impression targets that may no longer be achievable under the new counting methodology.

What should publishers and AdTech platforms do before February 2027?

The transition does not require publishers to make an immediate change to their ad tags.

However, there are several practical steps worth taking.

1. Establish a baseline.

Publishers should review their historical Count-on-Download and Begin-to-Render metrics to understand the potential difference.

Google recommends using historical reporting with a start date after 12 August 2026.

2. Identify the problem areas.

Break down the reporting by demand channel, inventory format, inventory type and device category.

This can help identify whether the difference is concentrated among particular buyers, creative types or devices.

3. Review creative performance.

Heavy creatives, synchronous scripts and multiple external dependencies can delay rendering.

Publishers and their technology partners should investigate these issues instead of assuming that all impression losses are caused by the measurement transition.

4. Revisit campaign forecasting and delivery commitments.

Publishers should understand how the new measurement methodology affects available inventory and contracted impression targets.

5. Reconcile reporting with buyers.

SSPs, DSPs and advertisers should review any existing discrepancies and establish a consistent understanding of the measurement methodology being used.

These steps are not just preparation for a Google update. They are good practices for improving programmatic delivery quality.

What does this mean for the future of programmatic advertising?

I think the most interesting part of this development is what it represents.

For a long time, the advertising industry has focused heavily on campaign delivery numbers.

How many impressions were purchased? How many were delivered? How many were reported? How much inventory was available?

But the next stage of advertising measurement needs to go beyond these basic numbers.

An impression should have a clearly defined delivery event. Viewability should establish whether the ad met visibility criteria. Attention and brand impact should be evaluated through appropriate measurement methods.

These are different stages, and the industry should avoid treating them as the same thing.

Google’s BTR transition is a step towards making the first stage more consistent.

I also see three wider opportunities emerging from this change.

First, supply-chain accountability.

As programmatic advertising becomes more complex, every additional intermediary and technical dependency should justify its contribution. If additional supply-chain hops delay rendering, the industry needs better visibility into where that delay occurs.

Second, stronger campaign reconciliation.

Advertisers, DSPs, SSPs and publishers need to work with more consistent measurement definitions. Better alignment can reduce unnecessary reporting disputes and make campaign delivery easier to evaluate.

Third, a more meaningful foundation for optimisation.

Over time, platforms can use rendering-related signals to identify inefficient creatives, problematic supply paths and delivery issues.

That creates an opportunity to move optimisation beyond simply finding available inventory towards finding inventory that can deliver advertising effectively.

My perspective: The industry needs to measure what actually happens, not just what gets requested

I see Google’s move to Begin-to-Render as more than an adjustment to impression counting.

It is a reminder that programmatic advertising needs stronger accountability at every stage of the transaction.

A successful auction does not automatically mean a successful impression. An ad download does not automatically mean a rendered creative. And a rendered creative does not automatically mean that a person has viewed or noticed the advertisement.

Each stage has a different meaning.

The industry should be more precise about these definitions because advertisers are investing in outcomes, publishers are monetising inventory and technology platforms are responsible for connecting the two.

The next competitive advantage in AdTech may not come only from having more inventory, more demand partners or better bidding algorithms.

It may also come from delivering a more reliable and measurable advertising experience.

An impression should represent more than an advertising file being downloaded. It should represent a clearly defined delivery event that every participant in the transaction can understand and evaluate.

That is the direction in which I believe programmatic measurement needs to move.
